import "./globals.css";

export const metadata = {
  title: "Can You Hack BTC?",
  description:
    "Crack the number into its two secret primes and win real bitcoin. A live, playable lesson in why Bitcoin is unbreakable. bitcoin++ Toronto.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
