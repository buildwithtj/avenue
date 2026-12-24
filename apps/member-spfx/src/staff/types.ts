/** A SharePoint list item. Every list row has these; the typed columns are in schema.generated.ts. */
export interface IRow { Id: number; Title?: string | null; Created?: string; Modified?: string; Attachments?: boolean }

export type FieldKind = 'text' | 'note' | 'number' | 'bool' | 'choice' | 'date' | 'datetime';
export interface IFieldMeta { name: string; label: string; kind: FieldKind; choices?: string[]; required?: boolean; help?: string }

/** Staff switches on AvenueStaffCapabilities. 'owner' is the owner accounts only. */
export type Capability = 'ApproveBookings' | 'ManageDocuments' | 'ViewPayments' | 'ManageMembers' | 'PostNotices' | 'ManageEquipment' | 'ViewEnvironment' | 'owner';

export interface IListMeta {
  titleLabel: string;
  /** Set only for lists staff may edit row by row (the old Data Editor). */
  label?: string; group?: string; key?: string; critical?: boolean; impact?: string; cap?: Capability;
  name?: string; facts?: string[]; sections?: { title: string; hint: string; fields: string[] }[];
  fields: IFieldMeta[];
}
