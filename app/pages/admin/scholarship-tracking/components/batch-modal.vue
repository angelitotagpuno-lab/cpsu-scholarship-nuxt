<script setup lang="ts">
import { reactive, computed, watch } from "vue";
import type { FormSubmitEvent } from "@nuxt/ui";
import { z } from "zod";

import { useScholarshipTrackingStore } from "~/stores/scholarship-tracking.store";

import type {
	ScholarshipTracking,
	ScholarGrant,
	TrackingOperationalFields,
} from "~/types/scholarship-tracking";

// ==================================================
// PROPS AND EMITS
// ==================================================

interface OfferingOption {
	label: string;
	value: string;
}

const props = defineProps<{
	record?: ScholarshipTracking;
	grant: ScholarGrant;
	offerings: OfferingOption[];
}>();

const emit = defineEmits<{
	close: [success: boolean];
}>();

// ==================================================
// STORE AND COMPOSABLES
// ==================================================

const store = useScholarshipTrackingStore();
const toast = useToast();

const isEdit = computed(() => Boolean(props.record));

const isArchived = computed(() => props.record?.isArchived ?? false);

// ==================================================
// SELECT OPTIONS
// ==================================================

const typeOptions: {
	label: string;
	value: "New" | "Continuing" | "unspecified";
}[] = [
	{
		label: "Not specified",
		value: "unspecified",
	},
	{
		label: "New",
		value: "New",
	},
	{
		label: "Continuing",
		value: "Continuing",
	},
];

const semesterOptions: {
	label: string;
	value: 1 | 2;
}[] = [
	{
		label: "1st Semester",
		value: 1,
	},
	{
		label: "2nd Semester",
		value: 2,
	},
];

// ==================================================
// OPERATIONAL STATUS CONFIGURATION
// ==================================================

const operationalStatuses = [
	{
		label: "Billing",
		status: "billingStatus",
		date: "dateBilled",
		dateLabel: "Date Billed",
		icon: "i-lucide-file-check",
	},
	{
		label: "Payroll",
		status: "payrollStatus",
		date: "datePayrolled",
		dateLabel: "Date Payrolled",
		icon: "i-lucide-wallet",
	},
	{
		label: "Stipend Release",
		status: "stipendReleaseStatus",
		date: "dateReleased",
		dateLabel: "Date Released",
		icon: "i-lucide-banknote",
	},
	{
		label: "Liquidation",
		status: "liquidationStatus",
		date: "dateLiquidated",
		dateLabel: "Date Liquidated",
		icon: "i-lucide-clipboard-check",
	},
] as const;

// ==================================================
// DATE VALIDATION
// ==================================================

function isCalendarDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
		return false;
	}

	const year = Number(value.slice(0, 4));
	const month = Number(value.slice(5, 7));
	const day = Number(value.slice(8, 10));

	if (year < 1 || month < 1 || month > 12 || day < 1) {
		return false;
	}

	const isLeapYear = year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);

	const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

	return day <= (daysInMonth[month - 1] ?? 0);
}

const dateSchema = z
	.string()
	.refine((value) => value === "" || isCalendarDate(value), "Enter a valid calendar date.");

// ==================================================
// ZOD SCHEMA
// ==================================================

const schema = z
	.object({
		offeringId: z.string().uuid("Select a valid scholarship offering."),

		batchNumber: z
			.string()
			.trim()
			.min(1, "Batch number is required.")
			.max(100, "Batch number must not exceed 100 characters."),

		type: z.enum(["New", "Continuing", "unspecified"]),

		semester: z.union([z.literal(1), z.literal(2)]),

		billingStatus: z.boolean(),
		dateBilled: dateSchema,

		payrollStatus: z.boolean(),
		datePayrolled: dateSchema,

		stipendReleaseStatus: z.boolean(),
		dateReleased: dateSchema,

		administrativeCost: z
			.string()
			.trim()
			.refine(
				(value) => value === "" || /^\d{1,10}(\.\d{1,2})?$/.test(value),
				"Enter a nonnegative amount with up to 10 integer digits and 2 decimal places.",
			),

		prDate: dateSchema,
		prArrived: z.boolean(),

		liquidationStatus: z.boolean(),
		dateLiquidated: dateSchema,
	})
	.superRefine((data, ctx) => {
		for (const item of operationalStatuses) {
			const completed = data[item.status];
			const date = data[item.date];

			// Completed status requires a date.
			if (completed && !date) {
				ctx.addIssue({
					code: "custom",
					path: [item.date],
					message: `${item.dateLabel} is required.`,
				});
			}

			// Incomplete status must not have a date.
			if (!completed && date) {
				ctx.addIssue({
					code: "custom",
					path: [item.date],
					message: `${item.dateLabel} must be empty when ${item.label} is incomplete.`,
				});
			}
		}
	});

// ==================================================
// FORM TYPES
// ==================================================

type Schema = z.output<typeof schema>;
type FormState = z.input<typeof schema>;

// ==================================================
// REACTIVE STATE
// ==================================================

const state = reactive<FormState>({
	offeringId: props.record?.offeringId ?? "",

	batchNumber: props.record?.batchNumber ?? "",

	type: props.record?.type ?? "unspecified",

	semester: props.record?.semester ?? 1,

	billingStatus: props.record?.billingStatus ?? false,

	dateBilled: props.record?.dateBilled ?? "",

	payrollStatus: props.record?.payrollStatus ?? false,

	datePayrolled: props.record?.datePayrolled ?? "",

	stipendReleaseStatus: props.record?.stipendReleaseStatus ?? false,

	dateReleased: props.record?.dateReleased ?? "",

	administrativeCost: props.record?.administrativeCost ?? "",

	prDate: props.record?.prDate ?? "",

	prArrived: props.record?.prArrived ?? false,

	liquidationStatus: props.record?.liquidationStatus ?? false,

	dateLiquidated: props.record?.dateLiquidated ?? "",
});

// ==================================================
// WATCHERS
// ==================================================

// Automatically clear the corresponding date when
// an operational status becomes incomplete.

for (const item of operationalStatuses) {
	watch(
		() => state[item.status],
		(completed) => {
			if (!completed) {
				state[item.date] = "";
			}
		},
		{
			flush: "sync",
		},
	);
}

// ==================================================
// ERROR HANDLING
// ==================================================

store.clearMutationErrors();

function getFieldError(field: string) {
	return store.fieldErrors.find((error) => error.field === field)?.message;
}

const rootFieldErrors = computed(() => {
	return store.fieldErrors.filter((error) => !(error.field in state));
});

// ==================================================
// PAYLOAD BUILDER
// ==================================================

function buildPayload(data: Schema): TrackingOperationalFields {
	return {
		batchNumber: data.batchNumber.trim(),

		type: data.type === "unspecified" ? null : data.type,

		semester: data.semester,

		billingStatus: data.billingStatus,

		dateBilled: data.billingStatus ? data.dateBilled : null,

		payrollStatus: data.payrollStatus,

		datePayrolled: data.payrollStatus ? data.datePayrolled : null,

		stipendReleaseStatus: data.stipendReleaseStatus,

		dateReleased: data.stipendReleaseStatus ? data.dateReleased : null,

		administrativeCost: data.administrativeCost.trim() || null,

		prDate: data.prDate || null,

		prArrived: data.prArrived,

		liquidationStatus: data.liquidationStatus,

		dateLiquidated: data.liquidationStatus ? data.dateLiquidated : null,
	};
}

// ==================================================
// FORM SUBMISSION
// ==================================================

async function onSubmit(event: FormSubmitEvent<Schema>) {
	if (store.isSaving || isArchived.value) {
		return;
	}

	const data = event.data;

	const payload = buildPayload(data);

	let success: boolean;

	if (props.record) {
		// PATCH:
		// Do not include offeringId, scholarGrant,
		// academicYear, archive flags, or audit fields.

		success = await store.updateTracking(props.record.id, payload);
	} else {
		// POST:
		// offeringId is required when creating a batch.

		const validOffering = props.offerings.some((offering) => offering.value === data.offeringId);

		if (!validOffering) {
			toast.add({
				title: "Invalid scholarship offering",
				description: "Please select an available scholarship offering.",
				color: "error",
			});

			return;
		}

		success = await store.addTracking({
			offeringId: data.offeringId,
			...payload,
		});
	}

	if (!success) {
		return;
	}

	toast.add({
		title: isEdit.value ? "Batch updated" : "Batch created",

		description: isEdit.value
			? "Scholarship tracking record updated successfully."
			: "Scholarship tracking record created successfully.",

		color: "success",
	});

	emit("close", true);
}

function onCancel() {
	if (store.isSaving) return;

	emit("close", false);
}
</script>

<template>
	<UModal
		:title="isEdit ? 'Edit Scholarship Batch' : 'Add Scholarship Batch'"
		:description="`${grant} Billing and Payroll Masterlist`"
		:dismissible="!store.isSaving"
		:close="!store.isSaving"
		:ui="{
			content: 'sm:max-w-2xl',
		}"
	>
		<template #body>
			<UForm
				:schema="schema"
				:state="state"
				class="space-y-5"
				@submit="onSubmit"
			>
				<!-- API ERROR -->
				<UAlert
					v-if="store.mutationError"
					color="error"
					variant="subtle"
					icon="i-lucide-alert-circle"
					:title="store.mutationError"
				/>

				<!-- ROOT VALIDATION ERRORS -->
				<div
					v-if="rootFieldErrors.length"
					class="space-y-2"
				>
					<UAlert
						v-for="(error, index) in rootFieldErrors"
						:key="index"
						color="error"
						variant="subtle"
						:title="error.message"
					/>
				</div>

				<!-- ARCHIVED RECORD NOTICE -->
				<UAlert
					v-if="isArchived"
					color="warning"
					variant="subtle"
					icon="i-lucide-archive"
					title="Archived tracking record"
					description="Archived records cannot be edited."
				/>

				<fieldset
					:disabled="store.isSaving || isArchived"
					class="space-y-5"
				>
					<!-- SCHOLARSHIP OFFERING -->
					<UFormField
						label="Scholarship Offering"
						name="offeringId"
						:error="getFieldError('offeringId')"
						required
					>
						<UInput
							v-if="record"
							:model-value="`${record.scholarGrant || 'Unknown'} — ${record.academicYear}`"
							disabled
							class="w-full"
						/>

						<USelect
							v-else
							v-model="state.offeringId"
							:items="offerings"
							value-key="value"
							label-key="label"
							placeholder="Select scholarship offering"
							class="w-full"
						/>

						<template #help>
							{{
								isEdit
									? "The associated offering cannot be changed."
									: "Scholar grant and academic year are automatically derived from the selected offering."
							}}
						</template>
					</UFormField>

					<UAlert
						v-if="!isEdit && offerings.length === 0"
						color="warning"
						variant="subtle"
						icon="i-lucide-info"
						title="No matching scholarship offerings available."
					/>

					<USeparator label="Batch Information" />

					<!-- BATCH INFORMATION -->
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<!-- BATCH NUMBER -->
						<UFormField
							label="Batch Number"
							name="batchNumber"
							:error="getFieldError('batchNumber')"
							required
						>
							<UInput
								v-model="state.batchNumber"
								type="text"
								:maxlength="100"
								placeholder="e.g. 13.1"
								class="w-full"
							/>
						</UFormField>

						<!-- SEMESTER -->
						<UFormField
							label="Semester"
							name="semester"
							:error="getFieldError('semester')"
							required
						>
							<USelect
								v-model="state.semester"
								:items="semesterOptions"
								value-key="value"
								label-key="label"
								class="w-full"
							/>
						</UFormField>

						<!-- TYPE -->
						<UFormField
							label="Type"
							name="type"
							:error="getFieldError('type')"
						>
							<USelect
								v-model="state.type"
								:items="typeOptions"
								value-key="value"
								label-key="label"
								class="w-full"
							/>
						</UFormField>

						<!-- ADMINISTRATIVE COST -->
						<UFormField
							label="Administrative Cost"
							name="administrativeCost"
							:error="getFieldError('administrativeCost')"
						>
							<UInput
								v-model="state.administrativeCost"
								type="text"
								inputmode="decimal"
								placeholder="0.00"
								:maxlength="13"
								class="w-full"
							>
								<template #leading>
									<span class="text-sm text-muted"> ₱ </span>
								</template>
							</UInput>
						</UFormField>
					</div>

					<USeparator label="Operational Status" />

					<p class="text-xs text-muted">
						Mark an operation as completed and provide its corresponding completion date.
					</p>

					<!-- OPERATIONAL STATUSES -->
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<div
							v-for="item in operationalStatuses"
							:key="item.status"
							class="space-y-3 rounded-lg border border-default p-4"
						>
							<!-- STATUS HEADER -->
							<div class="flex items-center justify-between gap-2">
								<div class="flex items-center gap-2">
									<UIcon
										:name="item.icon"
										class="size-5 text-muted"
									/>

									<span class="text-sm font-medium">
										{{ item.label }}
									</span>
								</div>

								<UBadge
									:color="state[item.status] ? 'success' : 'neutral'"
									variant="subtle"
								>
									{{ state[item.status] ? "Completed" : "Pending" }}
								</UBadge>
							</div>

							<!-- STATUS CHECKBOX -->
							<UFormField
								:name="item.status"
								:error="getFieldError(item.status)"
							>
								<UCheckbox
									v-model="state[item.status]"
									label="Mark as completed"
								/>
							</UFormField>

							<!-- COMPLETION DATE -->
							<UFormField
								:label="item.dateLabel"
								:name="item.date"
								:error="getFieldError(item.date)"
								:required="state[item.status]"
							>
								<UInput
									v-model="state[item.date]"
									type="date"
									:disabled="!state[item.status]"
									class="w-full"
								/>
							</UFormField>
						</div>
					</div>

					<USeparator label="PR Monitoring" />

					<!-- PR MONITORING -->
					<div class="space-y-3 rounded-lg border border-default p-4">
						<div class="flex items-center justify-between gap-2">
							<div class="flex items-center gap-2">
								<UIcon
									name="i-lucide-package-check"
									class="size-5 text-muted"
								/>

								<span class="text-sm font-medium"> PR Monitoring </span>
							</div>

							<UBadge
								:color="state.prArrived ? 'success' : 'neutral'"
								variant="subtle"
							>
								{{ state.prArrived ? "Arrived" : "Pending" }}
							</UBadge>
						</div>

						<div class="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
							<UFormField
								label="PR Date"
								name="prDate"
								:error="getFieldError('prDate')"
							>
								<UInput
									v-model="state.prDate"
									type="date"
									class="w-full"
								/>
							</UFormField>

							<UFormField
								name="prArrived"
								:error="getFieldError('prArrived')"
								class="pb-2"
							>
								<UCheckbox
									v-model="state.prArrived"
									label="PR Arrived"
								/>
							</UFormField>
						</div>

						<p class="text-xs text-muted">PR Date may be recorded even if PR has not arrived.</p>
					</div>
				</fieldset>

				<!-- FORM ACTIONS -->
				<div class="flex justify-end gap-2 border-t border-default pt-4">
					<UButton
						label="Cancel"
						color="neutral"
						variant="outline"
						:disabled="store.isSaving"
						@click="onCancel"
					/>

					<UButton
						type="submit"
						:label="isEdit ? 'Save Changes' : 'Create Batch'"
						:icon="isEdit ? 'i-lucide-save' : 'i-lucide-plus'"
						:loading="store.isSaving"
						:disabled="store.isSaving || isArchived || (!isEdit && offerings.length === 0)"
					/>
				</div>
			</UForm>
		</template>
	</UModal>
</template>
