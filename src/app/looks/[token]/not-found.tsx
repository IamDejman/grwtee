import { Shell } from "@/components/agreement/Shell";
import { Wordmark } from "@/components/ui/Wordmark";

export default function NotFound() {
  return (
    <Shell title="This link doesn't work any more">
      <p className="mt-6 px-2 font-body text-lg text-chalk sm:px-0">Ask <Wordmark /> for a new one.</p>
    </Shell>
  );
}
