// An error that maps straight to an HTTP response. Its message is safe to show to the client.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
