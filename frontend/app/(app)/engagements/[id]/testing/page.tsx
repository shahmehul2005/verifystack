import { redirect } from "next/navigation";

/** Testing is now a section of Fieldwork & testing. Old links land there. */
export default async function TestingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/engagements/${id}/fieldwork#testing`);
}
