import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const commands = await prisma.actionCommand.findMany({
      orderBy: { commandId: "asc" },
    });
    return NextResponse.json(commands);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const command = await prisma.actionCommand.create({
      data: {
        commandId: body.commandId,
        label: body.label,
        description: body.description ?? "",
        arguments: body.arguments,
      },
    });
    return NextResponse.json(command, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create command" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const command = await prisma.actionCommand.update({
      where: { commandId: body.commandId },
      data: {
        label: body.label,
        description: body.description ?? "",
        arguments: body.arguments,
      },
    });
    return NextResponse.json(command);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update command" },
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
    await prisma.actionCommand.delete({ where: { commandId } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete command" },
      { status: 500 }
    );
  }
}
