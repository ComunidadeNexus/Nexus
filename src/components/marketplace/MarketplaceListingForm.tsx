import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { getMarketplaceCategory, formatListingPrice } from "@/lib/marketplace";
import { useMarketplaceCatalog } from "@/hooks/useMarketplaceCatalog";
import {
  LISTING_IMAGE_LIMIT,
  listingImagePairPaths,
  validateCompressedListingImage,
  validateListingImage,
} from "@/lib/marketplaceListingForm";
import { compressListingImage } from "@/lib/marketplaceImageCompress";

const listingSchema = z.object({
  title: z.string().min(5, "Título deve ter pelo menos 5 caracteres").max(100),
  description: z.string().min(20, "Descrição deve ter pelo menos 20 caracteres").max(2000),
  price: z.coerce.number().min(0, "Preço deve ser positivo"),
  category: z.string().min(1, "Selecione uma categoria"),
  subcategory: z.string().optional(),
  condition: z.string().optional(),
  location: z.string().optional(),
  is_negotiable: z.boolean().default(false),
});

export type ListingFormData = z.infer<typeof listingSchema>;

const conditions = [
  { value: "novo", label: "Novo" },
  { value: "usado", label: "Usado" },
  { value: "recondicionado", label: "Recondicionado" },
];

type MarketplaceListingFormProps = {
  userId: string;
  submitLabel: string;
  initialValues?: Partial<ListingFormData>;
  initialImages?: string[];
  onSubmit: (data: ListingFormData, images: string[]) => Promise<void>;
  onCancel: () => void;
};

const MarketplaceListingForm = ({
  userId,
  submitLabel,
  initialValues,
  initialImages = [],
  onSubmit,
  onCancel,
}: MarketplaceListingFormProps) => {
  const { categories } = useMarketplaceCatalog();
  const [images, setImages] = useState<string[]>(initialImages);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<ListingFormData>({
    resolver: zodResolver(listingSchema),
    defaultValues: {
      title: initialValues?.title || "",
      description: initialValues?.description || "",
      price: initialValues?.price ?? 0,
      category: initialValues?.category || "",
      subcategory: initialValues?.subcategory || "",
      condition: initialValues?.condition || "",
      location: initialValues?.location || "",
      is_negotiable: initialValues?.is_negotiable || false,
    },
  });

  const watched = form.watch();
  const selectedCategory = getMarketplaceCategory(watched.category, categories);
  const previewPrice = useMemo(
    () => formatListingPrice(Number(watched.price) || 0),
    [watched.price],
  );

  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    if (images.length + files.length > LISTING_IMAGE_LIMIT) {
      toast.error("Máximo de 5 imagens permitido");
      event.target.value = "";
      return;
    }

    setIsUploading(true);
    try {
      for (const file of Array.from(files)) {
        const invalid = validateListingImage(file);
        if (invalid) {
          toast.error(invalid);
          continue;
        }
        const compressed = await compressListingImage(file);
        const tooBig = validateCompressedListingImage(compressed.full);
        if (tooBig) {
          toast.error(tooBig);
          continue;
        }
        const paths = listingImagePairPaths(userId, compressed.ext);
        const { error: uploadError } = await supabase.storage
          .from("marketplace")
          .upload(paths.full, compressed.full, {
            cacheControl: "3600",
            upsert: false,
            contentType: compressed.full.type,
          });
        if (uploadError) throw uploadError;
        const { error: thumbError } = await supabase.storage
          .from("marketplace")
          .upload(paths.thumb, compressed.thumb, {
            cacheControl: "3600",
            upsert: false,
            contentType: compressed.thumb.type,
          });
        if (thumbError) throw thumbError;
        const { data: urlData } = supabase.storage.from("marketplace").getPublicUrl(paths.full);
        setImages((prev) => [...prev, urlData.publicUrl]);
      }
    } catch (error) {
      console.error("Upload error:", error);
      toast.error("Erro ao enviar imagens");
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  };

  const handleSubmit = async (data: ListingFormData) => {
    if (images.length === 0) {
      toast.error("Adicione pelo menos uma imagem");
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(data, images);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <div className="rounded-xl border border-border bg-card p-4 sm:p-6">
        <div className="mb-6">
          <label className="block text-sm font-medium mb-2">Fotos do anúncio (máx. 5)</label>
          <div className="flex flex-wrap gap-3">
            {images.map((url, index) => (
              <div
                key={`${url}-${index}`}
                className="relative w-24 h-24 rounded-lg overflow-hidden group"
              >
                <img src={url} alt={`Imagem ${index + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}
                  className="absolute top-1 right-1 w-7 h-7 bg-destructive text-destructive-foreground rounded-full flex items-center justify-center"
                  aria-label={`Remover imagem ${index + 1}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
            {images.length < LISTING_IMAGE_LIMIT && (
              <label className="w-24 h-24 border-2 border-dashed border-border rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-primary transition-colors">
                {isUploading ? (
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                ) : (
                  <>
                    <ImagePlus className="w-6 h-6 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground mt-1">Adicionar</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={(event) => void handleImageUpload(event)}
                  className="hidden"
                  disabled={isUploading}
                />
              </label>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            JPG, PNG ou WebP. A foto é reduzida no aparelho (até 1600 px) e o envio continua com
            limite de 5 MB.
          </p>
        </div>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((data) => void handleSubmit(data))}
            className="space-y-6"
          >
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título do anúncio</FormLabel>
                  <FormControl>
                    <Input placeholder="Ex: Conta Valorant com skins" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descrição</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Descreva o item, o que está incluso e como combinam a entrega."
                      className="min-h-[120px] resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Preço (R$)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                    <Select
                      onValueChange={(value) => {
                        field.onChange(value);
                        form.setValue("subcategory", "");
                      }}
                      value={field.value}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories.map((category) => (
                          <SelectItem key={category.slug} value={category.slug}>
                            {category.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {selectedCategory && selectedCategory.highlights.length > 0 && (
              <FormField
                control={form.control}
                name="subcategory"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Item / jogo</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Opcional" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {selectedCategory.highlights.map((item) => (
                          <SelectItem key={item.slug} value={item.slug}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="condition"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Condição</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {conditions.map((condition) => (
                          <SelectItem key={condition.value} value={condition.value}>
                            {condition.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="location"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Localização</FormLabel>
                    <FormControl>
                      <Input placeholder="Ex: São Paulo, SP" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="is_negotiable"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border border-border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">Aceita negociação</FormLabel>
                    <FormDescription>
                      O combinado de valor fica entre vocês, fora da plataforma.
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1 min-h-11"
                onClick={onCancel}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="gradient"
                className="flex-1 min-h-11"
                disabled={isSubmitting}
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                {submitLabel}
              </Button>
            </div>
          </form>
        </Form>
      </div>

      <aside className="rounded-xl border border-border bg-card p-4 h-fit lg:sticky lg:top-20 mb-8 md:mb-0">
        <p className="text-xs uppercase tracking-wide text-muted-foreground mb-3">Prévia</p>
        <div className="aspect-[16/10] rounded-lg overflow-hidden bg-muted mb-3">
          {images[0] ? (
            <img src={images[0]} alt="" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-muted-foreground text-sm">
              Sem foto
            </div>
          )}
        </div>
        <h2 className="font-semibold line-clamp-2">{watched.title || "Título do anúncio"}</h2>
        <p className="text-primary font-bold mt-1">{previewPrice}</p>
        <p className="text-sm text-muted-foreground mt-2 line-clamp-4">
          {watched.description || "A descrição aparece aqui enquanto você escreve."}
        </p>
      </aside>
    </div>
  );
};

export default MarketplaceListingForm;
