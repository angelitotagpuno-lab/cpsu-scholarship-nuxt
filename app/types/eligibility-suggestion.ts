import type { Application } from "~/types/application";

export type PriorityProof = "fourPs" | "ip" | "pwd";

export interface EligibilityCriteriaSnapshot {
	minimumPriorityCount?: number;
	priorityProofs?: string[];
	rankingOrder?: string[];

	// Historical ranking criteria.
	maxGwa?: number | string | null;
	maxAnnualFamilyIncomeExclusive?: number | string | null;

	[key: string]: unknown;
}

export interface EligibilityRun {
	id: string;
	offeringId: string;
	generatedBy: string;
	generatedAt: string;
	criteriaSnapshot: EligibilityCriteriaSnapshot;
	suggestedCount: number;
}

export interface EligibilityGeneratedByUser {
	id?: string;
	firstName?: string;
	lastName?: string;
	name?: string;
	email?: string;
}

export interface EligibilitySuggestion {
	application: Application;

	rank: number;

	priorityCount: number;

	// Strings also support historical proof names.
	priorityProofs: string[];

	// Historical values may exist.
	// New suggestions return null.
	gwa: number | string | null;
	annualFamilyIncome: number | string | null;
}

export interface EligibilityRunSummary {
	run: EligibilityRun;
	generatedByUser: EligibilityGeneratedByUser | null;
}

export interface EligibilityRunDetail extends EligibilityRunSummary {
	suggestions: EligibilitySuggestion[];
}

export interface EligibilityRunListResponse {
	data: EligibilityRunSummary[];
}
