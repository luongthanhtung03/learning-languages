// The lessons from content/lessons.json. No database, so pages and client code can use it.
import lessonsFile from "@/content/lessons.json";

export type Lesson = { id: string; title: string };
export const BOOK = lessonsFile.book;
export const LESSONS: Lesson[] = lessonsFile.lessons;
export const lessonById = (id: string) => LESSONS.find((l) => l.id === id);
