import { useState } from "react";
import { Button } from "~/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "~/components/ui/dialog";
import { Textarea } from "~/components/ui/textarea";
import { editorState } from "~/components/editor/editor-state";
import { apiClient, type RouterOutputs } from "~/utils/api";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "~/components/ui/select";
import { useEffect } from "react";

export function CompareDialog() {
    const [open, setOpen] = useState(false);
    const [schema, setSchema] = useState("");
    const [schemas, setSchemas] = useState<RouterOutputs["manageSchema"]["getSchemas"]>([]);

    useEffect(() => {
        if (open) {
            void apiClient.manageSchema.getSchemas.query().then(setSchemas);
        }
    }, [open]);

    const handleCompare = () => {
        editorState.compareSchema = schema;
        setOpen(false);
    };

    const handleSelectSchema = async (id: string) => {
        if (!id) return;
        const data = await apiClient.manageSchema.getSchema.query({ id: Number(id) });
        if (data?.schema) {
            setSchema(data.schema);
        }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                    Compare
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
                <DialogHeader>
                    <DialogTitle>Compare Schema</DialogTitle>
                    <DialogDescription>
                        Paste the Prisma schema you want to compare with the current one, or select from your existing schemas.
                    </DialogDescription>
                </DialogHeader>
                <div className="grid gap-4 py-4">
                    {schemas && schemas.length > 0 && (
                        <Select onValueChange={handleSelectSchema}>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a schema to compare" />
                            </SelectTrigger>
                            <SelectContent>
                                {schemas.map((s: any) => (
                                    <SelectItem key={s.id} value={String(s.id)}>
                                        {s.title || `Schema ${s.id}`}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <Textarea
                        placeholder="Paste schema here..."
                        className="min-h-[300px] font-mono text-xs"
                        value={schema}
                        onChange={(e) => setSchema(e.target.value)}
                    />
                </div>
                <DialogFooter>
                    <Button onClick={handleCompare}>Compare</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
