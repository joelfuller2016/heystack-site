/**
 * First-party metrics stub. Accepts beacons and returns 204.
 * No third-party forwarding and no persistence in this version.
 */
export const onRequestPost = async (): Promise<Response> =>
  new Response(null, { status: 204 });

export const onRequest = async (context: { request: Request }): Promise<Response> => {
  if (context.request.method === "POST") {
    return new Response(null, { status: 204 });
  }
  return new Response(null, { status: 405 });
};
