import type { ApiErrorCode } from "../shared/types.js";

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  invalid: 400,
  slot_taken: 409,
  not_found: 404,
  upstream: 502,
  rate_limited: 429,
  login_disabled: 503,
};

export class StaffError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.code = code;
  }

  get status(): number {
    return STATUS[this.code];
  }
}
