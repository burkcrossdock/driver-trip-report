import { Shell } from "@/components/Shell";

export default function NotFound() {
  return (
    <Shell title="Not found">
      <p>That page is not here.</p>
      <a className="btn btn-primary btn-block" href="/">Home</a>
    </Shell>
  );
}
