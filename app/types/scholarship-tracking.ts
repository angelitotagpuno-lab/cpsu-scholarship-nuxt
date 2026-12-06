export type ScholarGrant = "TES" | "TDP";

export type TrackingType = "New" | "Continuing";

export type TrackingSemester = 1 | 2;

export interface ScholarshipTracking {
	id: string;
	offeringId: string;
	scholarshipProgramId: string | null;

	scholarGrant: string | null;
	batchNumber: string;
	type: TrackingType | null;
	semester: TrackingSemester;
	academicYear: string;

	billingStatus: boolean;
	dateBilled: string | null;

	payrollStatus: boolean;
	datePayrolled: string | null;

	stipendReleaseStatus: boolean;
	dateReleased: string | null;

	administrativeCost: string | null;

	prDate: string | null;
	prArrived: boolean;

	liquidationStatus: boolean;
	dateLiquidated: string | null;

	isArchived: boolean;

	createdAt: string;
	updatedAt: string;
	createdBy: string;
	updatedBy: string;
}

export interface TrackingMeta {
	total: number;
	page: number;
	perPage: number;
	totalPages: number;
	hasNext: boolean;
	hasPrev: boolean;
}

export interface TrackingSummary {
	total: number;
	billed: number;
	payrolled: number;
	released: number;
	liquidated: number;
	prArrived: number;
	administrativeCost: string;
}

export type TrackingSort =
	| "createdAt"
	| "updatedAt"
	| "batchNumber"
	| "semester"
	| "academicYear"
	| "dateBilled"
	| "datePayrolled"
	| "dateReleased"
	| "dateLiquidated"
	| "administrativeCost";

export interface TrackingFilters {
	scholarGrant?: ScholarGrant;
	scholarshipProgramId?: string;
	offeringId?: string;
	batchNumber?: string;
	academicYear?: string;
	semester?: TrackingSemester;
	type?: TrackingType | "null";

	billingStatus?: boolean;
	payrollStatus?: boolean;
	stipendReleaseStatus?: boolean;
	liquidationStatus?: boolean;
	prArrived?: boolean;

	isArchived?: boolean;
	search?: string;
}

export interface TrackingQuery extends TrackingFilters {
	page?: number;
	perPage?: number;
	sort?: TrackingSort;
	order?: "asc" | "desc";
}

export interface TrackingListResponse {
	data: ScholarshipTracking[];
	meta: TrackingMeta;
}

export interface TrackingOperationalFields {
	batchNumber: string;
	type: TrackingType | null;
	semester: TrackingSemester;

	billingStatus: boolean;
	dateBilled: string | null;

	payrollStatus: boolean;
	datePayrolled: string | null;

	stipendReleaseStatus: boolean;
	dateReleased: string | null;

	administrativeCost: string | null;

	prDate: string | null;
	prArrived: boolean;

	liquidationStatus: boolean;
	dateLiquidated: string | null;
}

export type CreateTrackingPayload = Pick<TrackingOperationalFields, "batchNumber" | "semester"> &
	Partial<Omit<TrackingOperationalFields, "batchNumber" | "semester">> & {
		offeringId: string;
	};

export type UpdateTrackingPayload = Partial<TrackingOperationalFields>;

export interface TrackingErrorDetail {
	field: string;
	message: string;
}

export interface TrackingApiError {
	error: {
		code: string;
		message: string;
		details?: TrackingErrorDetail[];
	};
}
