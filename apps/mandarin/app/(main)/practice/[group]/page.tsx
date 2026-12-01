import Link from "next/link";
import { notFound } from "next/navigation";
import { Practice } from "@/components/Practice";
import { groupById } from "@/lib/drills";

export default async function PracticePage({ params }: PageProps<"/practice/[group]">) {
  const group = groupById((await params).group);
  if (!group) notFound();
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/drills" className="link">
        ← Drills
      </Link>
      <div className="mt-8">
        <Practice group={group} />
      </div>
    </main>
  );
}
