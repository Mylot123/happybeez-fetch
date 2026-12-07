import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listPhotoOptions } from "@/lib/autopilot.functions";

type Props = { postId: string; disabled: boolean; onSelect: (photoId: string) => Promise<void> };

export function ReviewPhotoPicker({ postId, disabled, onSelect }: Props) {
  const search = useServerFn(listPhotoOptions);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 450);
    return () => clearTimeout(timer);
  }, [text]);
  const { data: photos = [], isFetching, isError, refetch } = useQuery({
    queryKey: ["review-photo-options", postId, query],
    queryFn: () => search({ data: { id: postId, query } }),
    staleTime: 60_000,
    retry: false,
  });
  const pending = isFetching || text.trim() !== query;
  return (
    <div className="space-y-3 min-w-0">
      <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); setQuery(text.trim()); }}>
        <Input type="search" aria-label="Zoek in beeldbank" placeholder="Metselbij, nest, werkplaats…" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="min-w-0" />
        {text && <Button type="button" variant="ghost" size="icon" title="Terug naar fotovoorstellen" aria-label="Terug naar fotovoorstellen" onClick={() => { setText(""); setQuery(""); }}><X /></Button>}
        <Button type="submit" size="icon" title="Zoek foto's" aria-label="Zoek foto's"><Search /></Button>
      </form>
      <div className="flex flex-wrap gap-1">
        {["Metselbij", "Nest", "Werkplaats", "Bijenhotel"].map((term) => <Button key={term} type="button" variant="outline" size="sm" onClick={() => { setText(term); setQuery(term); }}>{term}</Button>)}
      </div>
      <div aria-live="polite" aria-busy={pending}>
        {pending ? <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Foto's zoeken…</p>
          : isError ? <div role="alert" className="text-xs text-destructive">Foto's zoeken is niet gelukt. <Button variant="ghost" size="sm" onClick={() => void refetch()}>Opnieuw proberen</Button></div>
          : photos.length ? <div className="grid grid-cols-3 gap-2">
            {photos.map((photo) => <Button key={photo.id} type="button" variant="outline" disabled={disabled || !photo.url} title={photo.title} aria-label={`Kies foto: ${photo.title}`} onClick={() => void onSelect(photo.id)} className="h-auto w-full aspect-square p-0 overflow-hidden">
              {photo.url && <img src={photo.url} alt={photo.title} loading="lazy" className="w-full h-full object-cover" />}
            </Button>)}
          </div>
          : <p className="text-xs text-muted-foreground">Geen foto's gevonden{query ? ` voor “${query}”` : " bij dit bericht"}.</p>}
      </div>
    </div>
  );
}