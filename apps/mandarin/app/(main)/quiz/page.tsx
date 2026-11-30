import { Quiz } from "@/components/Quiz";

export const metadata = { title: "Ear quiz · Mandarin" };

export default function QuizPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Quiz />
    </main>
  );
}
