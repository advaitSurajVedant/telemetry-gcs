import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const vars = await prisma.computedVariable.findMany({
      orderBy: { name: "asc" },
    });
    return NextResponse.json(vars);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const variable = await prisma.computedVariable.upsert({
      where: { name: body.name },
      update: {
        inputs: body.inputs,
        expression: body.expression,
      },
      create: {
        name: body.name,
        inputs: body.inputs,
        expression: body.expression,
      },
    });
    return NextResponse.json(variable, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create variable" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const variable = await prisma.computedVariable.update({
      where: { name: body.originalName ?? body.name },
      data: {
        name: body.name,
        inputs: body.inputs,
        expression: body.expression,
      },
    });
    return NextResponse.json(variable);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update variable" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const name = searchParams.get("name");
    if (!name) {
      return NextResponse.json({ error: "Missing name" }, { status: 400 });
    }
    await prisma.computedVariable.delete({ where: { name } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete variable" },
      { status: 500 }
    );
  }
}
