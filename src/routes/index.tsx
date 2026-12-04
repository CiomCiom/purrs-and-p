import { createFileRoute } from "@tanstack/react-router";

import { QuietKitchen } from "@/components/quiet-kitchen/QuietKitchen";

const description =
  "A tiny late-evening comic you can play: carry a piece of food to the cat and listen to it purr.";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Feed the Kitty" },
      { name: "description", content: description },
      { property: "og:title", content: "Feed the Kitty" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: "https://puuuurrrrs.vercel.app/share-preview.png" },
      { name: "twitter:image", content: "https://puuuurrrrs.vercel.app/share-preview.png" },
    ],
  }),
  component: Index,
});

function Index() {
  return <QuietKitchen />;
}
