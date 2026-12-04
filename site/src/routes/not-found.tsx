export default function NotFound() {
  return (
    <section class="missing">
      <p class="eyebrow">404</p>
      <h1>That page does not exist.</h1>
      <p>The URL is wrong, or the page moved between releases.</p>
      <p>
        <a class="button" href="/docs/what-is-sql-builder/">
          Read the introduction
        </a>
      </p>
    </section>
  );
}
