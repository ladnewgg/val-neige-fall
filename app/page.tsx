import ValNeigeApp from "@/components/ValNeigeApp";
import { timeline } from "@/lib/service";

export default function Home() {
  return <ValNeigeApp data={timeline()} />;
}
