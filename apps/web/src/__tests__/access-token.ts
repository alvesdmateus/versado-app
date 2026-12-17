/** A token the app can read the account from, as the API issues them. Nobody checks its signature here. */
export const tokenOf = (userId: string) => `e30.${btoa(JSON.stringify({ sub: userId }))}.sig`;

/** The account a request was made for, as the API reads it. */
export const senderOf = (init?: RequestInit): string => {
  const token = new Headers(init?.headers).get("Authorization")?.split(".")[1];
  return token ? (JSON.parse(atob(token)) as { sub: string }).sub : "nobody";
};
