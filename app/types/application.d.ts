import type { FormAnswers } from "~/types/application-form";

export type ApplicationStatus =
	"pending" | "under_review" | "approved" | "accepted" | "rejected" | "cancelled";

export type ApplicationAddressType = "permanent" | "current";

export type ApplicationParentType = "father" | "mother" | "guardian";

export type ParentVitalStatus = "living" | "deceased" | "unknown";

export interface ApplicationAddress {
	id?: string;
	applicationId?: string;

	type: ApplicationAddressType;
	province: string;
	cityMunicipality: string;
	barangay?: string | null;
	street: string | null;
	zipCode: string;
}

export interface ApplicationParent {
	id?: string;
	applicationId?: string;

	type: ApplicationParentType;
	vitalStatus?: ParentVitalStatus | null;

	firstName: string;
	lastName: string;
	middleName?: string | null;
	extName?: string | null;
	occupation?: string | null;
	monthlyIncome?: string | null;
}

export interface ApplicationCourse {
	id: string;
	name: string;
	abbreviation?: string | null;
	major?: string | null;
}

export interface ApplicationOffering {
	id: string;
	scholarshipProgramId: string;
	schoolYear: string;
	amountPerSemester?: string;
	isActive?: boolean;

	scholarshipProgram?: {
		id: string;
		name: string;
		abbreviation?: string | null;
	} | null;
}

export interface Application {
	id: string;
	studentId: string;

	// Versioned application fields
	formVersionId?: string | null;
	answers?: FormAnswers | null;

	// Retained for compatibility with existing components.
	// New API responses use offering.id and course?.id.
	offeringId?: string;
	courseId?: string;

	firstName: string;
	lastName: string;
	middleName?: string | null;
	extName?: string | null;

	gender?: string;
	birthdate?: string;
	birthplace?: string | null;
	citizenship?: string | null;
	email?: string;
	contactNumber?: string;
	yearLevel?: string;
	gwa?: string | null;
	numberOfSiblings?: string | null;

	schoolSector?: string | null;
	schoolName?: string | null;
	schoolAddress?: string | null;
	otherFinancialAssistance?: string | null;

	pwdUrl?: string | null;
	ipUrl?: string | null;
	fourPsUrl?: string | null;

	status: ApplicationStatus;

	reviewedBy?: string | null;
	reviewedAt?: string | null;
	yearLevelAtApproval?: string | null;
	expectedGraduationSy?: string | null;
	maxPayoutSy?: string | null;

	createdAt?: string;
	updatedAt?: string;

	addresses?: ApplicationAddress[];
	parents?: ApplicationParent[];
	offering?: ApplicationOffering | null;
	course?: ApplicationCourse | null;
}

export interface ApplicationMeta {
	total: number;
	page: number;
	perPage: number;
	totalPages: number;
	hasNext: boolean;
	hasPrev: boolean;
}

export interface ApplicationListResponse {
	data: Application[];
	meta: ApplicationMeta;
}

export interface ApplicationQuery {
	page?: number;
	perPage?: number;
	search?: string;
	sort?: "firstName" | "lastName" | "middleName" | "createdAt";
	order?: "asc" | "desc";
}

export interface CreateApplicationPayload {
	// Temporarily optional for compatibility until Phase 2.
	formVersionId?: string;
	answers?: FormAnswers;

	studentId: string;
	offeringId: string;
	courseId: string;

	firstName: string;
	lastName: string;
	middleName?: string;
	extName?: string;

	gender: string;
	birthdate: string;
	birthplace?: string | null;
	citizenship?: string | null;
	email: string;
	contactNumber: string;

	yearLevel: string;
	gwa?: string | null;
	numberOfSiblings?: string | null;

	schoolSector?: string | null;
	schoolName?: string | null;
	schoolAddress?: string | null;
	otherFinancialAssistance?: string | null;

	pwdUrl?: string | null;
	ipUrl?: string | null;
	fourPsUrl?: string | null;

	addresses: {
		type: ApplicationAddressType;
		province: string;
		cityMunicipality: string;
		barangay?: string | null;
		street?: string | null;
		zipCode: string;
	}[];

	parents?: {
		type: ApplicationParentType;
		vitalStatus?: ParentVitalStatus | null;
		firstName: string;
		lastName: string;
		middleName?: string | null;
		extName?: string | null;
		occupation?: string | null;
		monthlyIncome?: string | null;
	}[];
}

// Strict payload for the new student application forms.
// This will be used in Phase 2.
export interface VersionedApplicationPayload extends CreateApplicationPayload {
	formVersionId: string;
	answers: FormAnswers;
}
