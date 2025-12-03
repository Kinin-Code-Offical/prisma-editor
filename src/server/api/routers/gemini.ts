/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import {
    formatSchema,
    schemaToDmmf,
} from "~/lib/prisma-dmmf-extended";
import { TRPCClientError } from "@trpc/client";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { z } from "zod";
import { env } from "~/env.mjs";
import { createTRPCRouter, publicProcedure } from "~/server/api/trpc";

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-pro" });

const firstLines = `
generator client {
  provider = "prisma-client-js"
}
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}`;

export const geminiRouter = createTRPCRouter({
    prismaAiPrompt: publicProcedure
        .input(z.string())
        .mutation(async ({ input }) => {
            try {
                const prompt = `write a valid Prisma schema of Prisma ORM.specify attributes for all fields wherever necessary.The database schema should be fully functional so specify all relations between tables. the database is described by the following: "${input}" \n respond by completing the code bellow without any explanation. only schema code should be in the response.\n ${firstLines}`;

                const result = await model.generateContent(prompt);
                const response = await result.response;
                let text = response.text();

                if (!text) throw new TRPCClientError("PROMPT_FAILED");

                // Clean up markdown code blocks if present
                text = text.replace(/```prisma/g, "").replace(/```/g, "");

                const geminiOutput = `
${firstLines}
${text}
`;

                let schema = geminiOutput;
                // in some cases not all errors removed
                let iterate = true;
                const iterations: string[] = [];
                while (iterate) {
                    const r = await removeErrorLines(schema);
                    if (r === false) iterate = r;
                    else {
                        schema = r;
                        iterations.push(r);
                    }
                }

                const formatted = await formatSchema({ schemas: [['schema.prisma', schema]] });
                const formattedSchema = (formatted as any)[0][1];

                return formattedSchema;
            } catch (error) {
                console.log(error);
                throw new TRPCClientError("PROMPT_FAILED");
            }
        }),
});

const removeErrorLines = async (schema: string) => {
    const resultArr = schema.split("\n").filter((l) => !l.includes("//"));

    const dmmf = await schemaToDmmf(schema);

    if (!("errors" in dmmf)) return false;

    if (Array.isArray(dmmf.errors)) {
        dmmf.errors.forEach((e: { row: string }) => {
            delete resultArr[Number(e.row) - 1];
        });
    }

    return resultArr.filter((l) => l).join("\n");
};
