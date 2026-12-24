export class PasswordRequiredError extends Error {
  readonly code = "needs_password" as const;
  constructor(message = "Statement PDF requires a password") {
    super(message);
    this.name = "PasswordRequiredError";
  }
}

export class WrongPasswordError extends Error {
  readonly code = "wrong_password" as const;
  constructor(message = "Incorrect statement PDF password") {
    super(message);
    this.name = "WrongPasswordError";
  }
}

export class MalformedOutputError extends Error {
  readonly code = "malformed_output" as const;
  constructor(message = "Extracted statement output failed schema validation") {
    super(message);
    this.name = "MalformedOutputError";
  }
}

export class RateLimitError extends Error {
  readonly code = "rate_limited" as const;
  constructor(message = "Statement processing rate limit exceeded") {
    super(message);
    this.name = "RateLimitError";
  }
}

export class ExtractionError extends Error {
  readonly code = "extraction_failed" as const;
  constructor(message = "Could not extract transactions from statement") {
    super(message);
    this.name = "ExtractionError";
  }
}
