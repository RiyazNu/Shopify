import { useParams } from "react-router";

export default function HelloNameRoute() {
  const { name } = useParams();

  return (
    <div className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Hello {name}</h1>
    </div>
  );
}

