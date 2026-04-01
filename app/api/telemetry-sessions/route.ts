import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (id) {
      // Return full session data for a specific session
      const session = await prisma.telemetrySession.findUnique({
        where: { id },
      });
      if (!session) {
        return NextResponse.json({ error: "Session not found" }, { status: 404 });
      }
      return NextResponse.json(session);
    }

    // Return list of sessions (summary only)
    const sessions = await prisma.telemetrySession.findMany({
      orderBy: { savedAt: "desc" },
      select: { id: true, name: true, description: true, savedAt: true },
    });
    return NextResponse.json(sessions);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = await prisma.telemetrySession.create({
      data: {
        name: body.name,
        description: body.description ?? "",
        schemas: body.schemas,
        data: body.data,
      },
    });
    return NextResponse.json(session, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save session" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing id" }, { status: 400 });
    }
    await prisma.telemetrySession.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete session" },
      { status: 500 }
    );
  }
}
