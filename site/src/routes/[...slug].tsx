import { Title } from "@solidjs/meta";
import NotFound from "../components/NotFound";

export default function CatchAll() {
  return (
    <>
      <Title>Page not found — sql-builder</Title>
      <NotFound />
    </>
  );
}
