const headers = { "Cache-Control": "no-store" };

export async function POST() {
  return Response.json(
    {
      error:
        "Personal API keys are not accepted. Connect this service through its secure sign-in flow.",
      method: "oauth",
    },
    { headers, status: 410 },
  );
}
