import { formatSchema } from "@prisma/internals";
import { printGeneratorConfig } from "@prisma/engine-core";
import { getConfig, getDMMF } from "@prisma/internals";
import stripAnsi from "strip-ansi";

export * from "@prisma/generator-helper";
export type { ConfigMetaFormat } from "@prisma/internals";
export type { ConnectorType } from "@prisma/generator-helper";


// src/util/parser.ts
const attributeHandlers: any = {
    default: (value: any, kind: any) => {
        if (Array.isArray(value)) {
            if (kind === "enum" || typeof value === "number" || typeof value === "boolean") {
                return `@default(${JSON.stringify(value).replaceAll(`"`, "")})`;
            }
            return `@default(${JSON.stringify(value)})`;
        }
        if (kind === "enum" || typeof value === "number" || typeof value === "boolean") {
            return `@default(${value})`;
        }
        if (typeof value === "string") {
            return `@default("${value}")`;
        }
        if (typeof value === "object") {
            const defaultObject = value;
            return `@default(${defaultObject.name}(${defaultObject.args.length ? `"${Array.isArray(defaultObject.args) ? defaultObject.args.join(",") : defaultObject.args}"` : ""}))`;
        }
        return "";
    },
    isId: (value: any) => value ? "@id" : "",
    isUnique: (value: any) => value ? "@unique" : "",
    native: (value: any) => value ? `${value}` : "",
    isUpdatedAt: (value: any) => value ? "@updatedAt" : "",
    dbName: (value: any) => value ? `@map("${value}")` : "",
    columnName: (value: any) => value ? `@map("${value}")` : "",
    comment: (value: any) => value ? `//${value}` : ""
};

function handleAttributes(attributes: any, kind: any) {
    const {
        relationFromFields,
        relationToFields,
        relationName,
        relationOnDelete
    } = attributes;
    const relationOnUpdate = attributes?.relationOnUpdate;
    if (kind === "object" && relationFromFields) {
        return `@relation(name: "${relationName}"${relationFromFields.length > 0 ? `, fields: [${relationFromFields}], references: [${relationToFields}]` : ""}${relationOnUpdate ? `, onUpdate: ${relationOnUpdate}` : ""}${relationOnDelete ? `, onDelete: ${relationOnDelete}` : ""}) ${attributes?.comment ? "//" + attributes.comment : ""}`;
    }
    return Object.entries(attributes).map(([key, value]) => attributeHandlers[key]?.(value, kind) ?? "").join(" ");
}

function handleFields(fields: any[]) {
    return fields.map((fields2) => {
        const { name, kind, type, isRequired, isList, ...attributes } = fields2;
        if (kind === "comment") {
            return `//${name}`;
        }
        const fieldAttributes = handleAttributes(attributes, kind);
        return `${name} ${type}${isList ? "[]" : isRequired ? "" : "?"} ${fieldAttributes}`;
    }).join("\n");
}

function handlePrimaryKey(primaryKeys: any) {
    if (!primaryKeys || !primaryKeys.fields || primaryKeys.fields.length === 0)
        return "";
    return `@@id([${primaryKeys.fields.join(", ")}])`;
}

function handleUniqueFields(uniqueFields: any[]) {
    return uniqueFields.length > 0 ? uniqueFields.map((eachUniqueField) => `@@unique([${eachUniqueField.join(", ")}])`).join("\n") : "";
}

function handleDbName(dbName: any) {
    return dbName ? `@@map("${dbName}")` : "";
}

function handleUrl(envValue: any) {
    const value = envValue.fromEnvVar ? `env("${envValue.fromEnvVar}")` : envValue.value;
    return `url = ${value}`;
}

function handleProvider(provider: any) {
    return `provider = "${provider}"`;
}

function deserializeModel(model: any) {
    const {
        name,
        uniqueFields,
        dbName,
        primaryKey,
        index,
        startComments = [],
        endComments = []
    } = model;
    const indexs = index;
    const fields = model.fields;
    const output = `
${startComments.map((c: any) => "// " + c).join("\n")}

model ${name} {
${handleFields(fields)}
${handleUniqueFields(uniqueFields)}
${handleDbName(dbName)}
${handlePrimaryKey(primaryKey)}
${indexs?.join("\n") || ""}
}

${endComments.map((c: any) => "// " + c).join("\n")}
`;
    return output;
}

function deserializeDatasource(datasource: any) {
    const { activeProvider: provider, name, url } = datasource;
    return `
datasource ${name} {
	${handleProvider(provider)}
	${handleUrl(url)}
}`;
}

function deserializeEnum({ name, values, dbName }: any) {
    const outputValues = values.map(({ name: name2, dbName: dbName2 }: any) => {
        let result = name2;
        if (name2 !== dbName2 && dbName2)
            result += `@map("${dbName2}")`;
        return result;
    });
    return `
enum ${name} {
	${outputValues.join("\n	")}
	${handleDbName(dbName || null)}
}`;
}

function dmmfModelsdeserializer(models: any[]) {
    return models.map((model) => deserializeModel(model)).join("\n");
}

function datasourcesDeserializer(datasources: any[]) {
    return datasources.map((datasource) => deserializeDatasource(datasource)).join("\n");
}

function generatorsDeserializer(generators: any[]) {
    return generators.map((generator) => {
        let result = printGeneratorConfig(generator);
        if (Object.keys(generator.config).length >= 0) {
            for (const key in generator.config) {
                result = addTextBeforeLastBrace(
                    result,
                    `${key} = "${generator.config[key]}"
`
                );
            }
        }
        return result;
    }).join("\n");
}

function addTextBeforeLastBrace(input: string, textToAdd: string) {
    const lastBraceIndex = input.lastIndexOf("}");
    if (lastBraceIndex === -1) {
        return input + textToAdd;
    }
    return input.slice(0, lastBraceIndex) + textToAdd + input.slice(lastBraceIndex);
}

function dmmfEnumsDeserializer(enums: any[]) {
    return enums.map((each) => deserializeEnum(each)).join("\n");
}

// src/dmmfToSchema.ts
export const dmmfToSchema = async ({
    dmmf: { models, enums },
    config: { datasources, generators }
}: any) => {
    const outputSchema = [
        datasourcesDeserializer(datasources),
        generatorsDeserializer(generators),
        dmmfModelsdeserializer(models),
        dmmfEnumsDeserializer(enums)
    ].filter((e) => e).join("\n\n\n");
    const formatted = await formatSchema({ schemas: [['schema.prisma', outputSchema]] });
    return (formatted as any)[0][1];
};

// src/processLine.ts
function processLine(line: string, index: number, datamodel: any, currentModel: any, startComments: any[], lines: string[]) {
    if (line.includes("model")) {
        currentModel = processModelLine(line, datamodel, startComments);
        startComments = [];
    }
    if (line.includes("@db")) {
        currentModel = processDbLine(line, currentModel);
    }
    if (line.includes("//")) {
        const result = processCommentLine(
            line,
            index,
            currentModel,
            startComments,
            lines
        );
        currentModel = result.currentModel;
        startComments = result.startComments;
    }
    if (line.includes("@@index")) {
        currentModel = processIndexLine(line, currentModel);
    }
    if (line.includes("}")) {
        currentModel = undefined;
    }
    if (line.includes("onUpdate")) {
        currentModel = processOnUpdateLine(line, currentModel);
    }
    if (line.includes("Unsupported")) {
        const words = line.split(" ").filter((w) => w);
        const fieldName = words[0];
        const type = words[1] || "";
        const defaultValue = words.find((w) => w.includes("@default"));
        const defaultNameAndArgs = defaultValue ? getDefaultNameAndArgs(defaultValue) : null;
        currentModel?.fields.push({
            name: fieldName,
            kind: "unsupported",
            isList: false,
            isRequired: !type.includes("?"),
            isUnique: false,
            isId: false,
            isReadOnly: false,
            hasDefaultValue: !!defaultNameAndArgs,
            type: type.replaceAll("?", ""),
            isGenerated: false,
            isUpdatedAt: false,
            default: defaultNameAndArgs
        });
    }
    return { currentModel, startComments };
}

function getDefaultNameAndArgs(input: string) {
    const regex = /@default\((\w+)(?:\((.*?)\))?\)/;
    const match = input.match(regex);
    if (!match) {
        return null;
    }
    const [, name, args] = match;
    const result: any = { name };
    if (args) {
        result.args = args.replace(/^"(.*)"$/, "$1");
    }
    return result;
}

function processModelLine(line: string, datamodel: any, startComments: any[]) {
    const modelName = line.trim().split(" ")[1];
    const model = datamodel.models.find((m: any) => m.name === modelName);
    if (model && startComments.length > 0) {
        return { ...model, startComments: [...startComments] };
    }
    return model;
}

function processDbLine(line: string, model: any) {
    if (!model)
        return model;
    const [field] = line.trim().split(" ");
    const dbTypeRegex = /@db\.(\w+(?:\([^)]*\))?)/;
    const match = line.trim().match(dbTypeRegex);
    if (match) {
        const updatedFields = model.fields.map(
            (f: any) => f.name === field ? { ...f, native: match[0] } : f
        );
        return { ...model, fields: updatedFields };
    }
    return model;
}

function processCommentLine(line: string, index: number, model: any, startComments: any[], lines: string[]) {
    const parts = line.trim().split("//");
    const comment = parts[1] ? parts[1].trim() : "";
    const isCommentLine = line.trim().startsWith("//");
    if (!isCommentLine) {
        return {
            currentModel: processInlineComment(line, comment, model),
            startComments
        };
    } else {
        return processStandaloneComment(
            comment,
            index,
            lines,
            model,
            startComments
        );
    }
}

function processInlineComment(line: string, comment: string, model: any) {
    if (!model)
        return model;
    const field = line.trim().split(" ")[0];
    const updatedFields = model.fields.map(
        (f: any) => f.name === field ? { ...f, comment } : f
    );
    return { ...model, fields: updatedFields };
}

function processStandaloneComment(comment: string, index: number, lines: string[], model: any, startComments: any[]) {
    if (!model) {
        return { currentModel: model, startComments: [...startComments, comment] };
    }
    const lastLine = lines[index - 1];
    const [lastField] = lastLine ? lastLine.trim().split(" ") : [""];
    const commentField = {
        kind: "comment",
        name: comment
    };
    let updatedFields;
    if (lastField === "model") {
        updatedFields = [commentField, ...model.fields];
    } else {
        const fieldIndex = model.fields.findIndex((f: any) => f.name === lastField);
        if (fieldIndex !== -1) {
            updatedFields = [
                ...model.fields.slice(0, fieldIndex + 1),
                commentField,
                ...model.fields.slice(fieldIndex + 1)
            ];
        } else {
            updatedFields = [...model.fields, commentField];
        }
    }
    return { currentModel: { ...model, fields: updatedFields }, startComments };
}

function processIndexLine(line: string, model: any) {
    if (!model)
        return model;
    const index = line.trim();
    return { ...model, index: [...model.index || [], index] };
}

function processOnUpdateLine(line: string, model: any) {
    if (!model)
        return model;
    const [field, ...rest] = line.trim().split(" ");
    const onUpdate = rest.find((word) => word.startsWith("onUpdate:"))?.split(":")[1];
    const updatedFields = model.fields.map(
        (f: any) => f.name === field ? { ...f, relationOnUpdate: onUpdate } : f
    );
    return { ...model, fields: updatedFields };
}

// src/handleError.ts
export enum ErrorTypes {
    Prisma = 0,
    Other = 1
}

export function handleError(error: any) {
    const message = stripAnsi(error.message);
    if (message.includes("error: ")) {
        return { errors: parseDMMFError(message), type: ErrorTypes.Prisma };
    } else {
        return { errors: [{ reason: message, row: "0" }], type: ErrorTypes.Other };
    }
}

const errRegex = /^(?:Error validating.*?:)?(.+?)\n  -->  schema\.prisma:(\d+)\n/;
const parseDMMFError = (error: string) => error.split("error: ").slice(1).map((msg) => {
    const match = msg.match(errRegex);
    return match ? { reason: match[1] || "", row: match[2] || "0" } : { reason: msg, row: "0" };
});

// src/schemaToDmmf.ts
export const schemaToDmmf = async (schema: string) => {
    try {
        const { datamodel, config } = await processSchema(schema);
        return { datamodel, config };
    } catch (error) {
        try {
            const { datamodel, config } = await processSchema(
                removeZenStackSyntax(schema)
            );
            return { datamodel, config };
        } catch (error2) {
            return handleError(error2);
        }
    }
};

function removeZenStackSyntax(schema: string) {
    schema = schema.replace(/^import\s+.*$/gm, " ");
    schema = schema.replace(/plugin\s+\w+\s*{[^}]*}/gs, (match) => {
        const lineCount = (match.match(/\n/g) || []).length;
        return "\n".repeat(lineCount);
    });
    schema = schema.replace(/@(email|omit|password)(\(.+?\))?/g, " ");
    schema = schema.split("\n").map((line) => {
        if (line.includes("@@allow")) {
            return " ";
        }
        return line;
    }).join("\n");
    schema = schema.replace(
        /model\s+\w+\s+extends\s+\w+\s*{[^}]*}/gs,
        (match) => {
            const lineCount = (match.match(/\n/g) || []).length;
            return "\n".repeat(lineCount);
        }
    );
    schema = schema.replace(/auth\(\)/g, " ");
    schema = schema.replace(/@use\(.+?\)/g, " ");
    schema = schema.replace(/@relation\.(fields|references)/g, " ");
    schema = schema.replace(/@default\(cuid\(\)\)/g, "@default(uuid())");
    schema = schema.replace(
        /@(?!id|default|unique|relation|updatedAt|map)[\w.]+(\(.+?\))?/g,
        " "
    );
    schema = schema.split("\n").filter((line) => line.trim() !== " ").join("\n");
    return schema;
}

async function processSchema(schema: string) {
    const { datamodel: originalDatamodel } = await getDMMF({ datamodel: schema });
    const config = await getConfig({
        datamodel: schema,
        ignoreEnvVarErrors: true
    });
    const lines = schema.split("\n");
    const datamodel = JSON.parse(
        JSON.stringify(originalDatamodel)
    );
    let currentModel: any;
    let startComments: any[] = [];
    lines.forEach((line, index) => {
        const result = processLine(
            line,
            index,
            datamodel,
            currentModel,
            startComments,
            lines
        );
        currentModel = result.currentModel;
        const currentModelIndex = datamodel.models.findIndex(
            (m: any) => m.name === currentModel?.name
        );
        if (currentModelIndex !== -1 && currentModel) {
            datamodel.models[currentModelIndex] = currentModel;
        }
        startComments = result.startComments;
    });
    if (startComments.length > 0 && currentModel) {
        currentModel.endComments = [...startComments];
    }
    return { datamodel, config };
}

export { formatSchema };
