import "@fontsource-variable/manrope";
import "../styles/globals.css";
import { Suspense } from "react";
import { Providers } from "./Providers";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <title>Canvas Review</title>
        <meta
          name="description"
          content="Collaborative image feedback with anchored comments"
        />
        <meta name="robots" content="noindex" />
        <meta name="viewport" content="width=device-width, user-scalable=no" />
      </head>
      <body>
        <Providers>
          <Suspense>{children}</Suspense>
        </Providers>
      </body>
    </html>
  );
}
