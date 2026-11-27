// Text to show for a failed API call or captcha check.
export function errorMessage(err) {
  if (err.response) {
    return (
      err.response.data?.message ||
      "The server is unavailable. Please try again in a few minutes."
    );
  }
  // A request that got no reply at all, as opposed to our own thrown errors.
  if (err.request) {
    return "Cannot reach the server. Check your connection and try again.";
  }
  return err.message || "Something went wrong, please try again later.";
}
