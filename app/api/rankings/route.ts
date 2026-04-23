import { NextResponse } from 'next/server';

const GS_URL = process.env.NEXT_PUBLIC_GOOGLE_SHEET_URL || "https://script.google.com/macros/s/AKfycbyLgex1AryPNA3OciSU4WMa-k-APMVIxjmrYtAMVFEgF7Uee4jfq3mWYBsjHJieIU1fYw/exec";

export const revalidate = 0;

export async function GET() {
  try {
    const res = await fetch(`${GS_URL}?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return NextResponse.json({ error: "GAS Error" }, { status: res.status });
    const data = await res.json();
    return NextResponse.json(data);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const res = await fetch(GS_URL, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" }
    });
    const text = await res.text();
    return NextResponse.json({ message: text });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
