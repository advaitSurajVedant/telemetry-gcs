import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const schemas = await prisma.commandSchema.findMany({
      orderBy: { commandId: "asc" },
    });
    return NextResponse.json(schemas);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const schema = await prisma.commandSchema.create({
      data: {
        commandId: body.commandId,
        label: body.label,
        fields: body.fields,
        bitFields: body.bitFields ?? null,
      },
    });
    return NextResponse.json(schema, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create schema" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const schema = await prisma.commandSchema.update({
      where: { commandId: body.commandId },
      data: {
        label: body.label,
        fields: body.fields,
        bitFields: body.bitFields ?? null,
      },
    });
    return NextResponse.json(schema);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update schema" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const commandId = parseInt(searchParams.get("commandId") ?? "", 10);
    if (isNaN(commandId)) {
      return NextResponse.json({ error: "Missing commandId" }, { status: 400 });
    }
    await prisma.commandSchema.delete({ where: { commandId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete schema" },
      { status: 500 }
    );
  }
}
