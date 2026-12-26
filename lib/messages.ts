export type Recipient = {
  id: string;
  name: string;
  signer: string;
  body: string | null;
};
export type Message = Recipient & { body: string };

export function hasBody(person: Recipient): person is Message {
  return Boolean(person.body?.trim());
}
