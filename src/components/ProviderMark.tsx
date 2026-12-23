import Image from "next/image";
import { Blocks } from "lucide-react";
const marks: Record<string, string> = {
  GA4: "analytics.svg",
  "Google Analytics": "analytics.svg",
  "Google Analytics 4": "analytics.svg",
  "Search Console": "search-console.png",
  Brevo: "brevo.svg",
  LinkedIn: "linkedin.svg",
  Webflow: "webflow.png",
  YouTube: "youtube.png",
  "Google Ads": "ads.png",
};
export function ProviderMark({ name }: { name: string }) {
  const src = marks[name];
  return (
    <span className="providerMark" aria-hidden="true">
      {src ? (
        <Image
          alt=""
          width={32}
          height={32}
          unoptimized
          src={"/brands/" + src}
        />
      ) : (
        <Blocks size={25} />
      )}
    </span>
  );
}
