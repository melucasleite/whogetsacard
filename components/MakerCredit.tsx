/** Who makes the app. It stays in English on every page: it is a name. */
export default function MakerCredit({
  className = "",
}: {
  className?: string;
}) {
  return (
    <p lang="en" dir="ltr" className={`text-sm text-muted ${className}`}>
      A{" "}
      <a
        href="https://lucasleite.us"
        target="_blank"
        rel="noopener"
        className="font-medium text-ink underline-offset-4 hover:underline"
      >
        lucasleite.us
      </a>{" "}
      product
    </p>
  );
}
