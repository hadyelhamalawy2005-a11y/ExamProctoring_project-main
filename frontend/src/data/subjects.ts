import { listMySubjects } from '../api/instructor';

// The courses the instructor may attach an exam to. GET /api/subjects answers with the courses the signed-in instructor
// teaches (Admin: all, Student: enrolled), each with isResponsible. The exam's subject is what publishing needs: an
// exam goes to every active student enrolled in its course (accessMode CourseEnrollment).

export interface Subject {
  id: string;
  name: string;
  status: 'Active' | 'Archived';
}

export async function listSubjects(): Promise<readonly Subject[]> {
  try {
    const { items } = await listMySubjects();
    return items.map((item) => ({
      id: item.id,
      name: item.code ? `${item.name} (${item.code})` : item.name,
      status: item.status,
    }));
  } catch {
    // No course list (the call failed): the form still opens, with no course to choose. The server refuses to publish
    // an exam without a course and says so, which is better than a made-up list here.
    return [];
  }
}

export const subjectName = (subjects: readonly Subject[], id: string | null | undefined): string | null =>
  subjects.find((subject) => subject.id === id)?.name ?? null;
