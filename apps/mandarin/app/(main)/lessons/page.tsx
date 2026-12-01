import { Lessons } from "@/components/Lessons";

export const metadata = { title: "Lessons · Mandarin" };

export default function LessonsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Lessons />
    </main>
  );
}
