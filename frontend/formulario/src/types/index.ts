export type Page =
  | "home"
  | "add-driver"
  | "add-form"
  | "history"
  | "new-form"
  | "fill-form"
  | "preview";

export interface Driver {
  id: string;
  name: string;
}

export interface FormData {
  id: number;
  driverId: string;
  driverName: string;
  formType: string;
  formTypeId: string;
  createdAt: string;
}

export interface FormField {
  id: string;
  name: string;
  type: string;
  required: boolean;
  originalText: string;
  position: number;
  defaultValue?: string; // <- novo campo para opcional com valor/mensagem padrão
}

export interface PreviewPdfItem {
  driver: Driver;
  url: string;
  submissaoId?: number;
  formName?: string;
}
