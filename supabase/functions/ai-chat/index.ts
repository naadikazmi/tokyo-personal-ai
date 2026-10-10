// Retired: cloud chat bypassed the local permission and cancellation boundary.
// Existing deployments must be redeployed or removed to retire the old endpoint.
Deno.serve(() => new Response(JSON.stringify({
  error: 'This endpoint is retired. Use the authenticated Tokyo local API.',
  code: 'ENDPOINT_RETIRED',
}), { status: 410, headers: { 'Content-Type': 'application/json' } }));
