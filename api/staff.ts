import { handleStaffRequest } from "../server/staff-api.js";

const handle = (request: Request) => handleStaffRequest(request, { env: process.env });

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
