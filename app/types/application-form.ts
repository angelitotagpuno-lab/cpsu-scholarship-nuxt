export type ProgramType = "tes" | "tdp";

export type FormAnswers = Record<string, string | boolean | null>;

export interface FormField {
	key: string;
	label: string;
	type: "text" | "boolean" | "select";
	required: boolean;
	options?: string[];
}

export interface FormDefinition {
	programType: ProgramType;
	instructions?: string;
	fields: FormField[];
	exportColumns: {
		key: string;
		header: string;
	}[];
}

export interface FormVersion {
	id: string;
	offeringId: string;
	programType: ProgramType;
	version: number;
	memoReference: string | null;
	definition: FormDefinition;
	publishedAt: string;
	createdAt: string;
}

export type FormTemplates = Record<ProgramType, FormDefinition>;

export interface PublishFormPayload {
	offeringId: string;
	version: number;
	memoReference?: string | null;
	definition: FormDefinition;
}
