<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import { useScholarshipOfferingStore } from "~/stores/scholarship-offering.store";
import { useAuthStore } from "~/stores/auth.store";

import { applicationFormService } from "~/services/application-form.service";
import { parseApiError } from "~/utils/api-error";

import type { ScholarshipOffering } from "~/types/scholarship-offering";
import type { FormVersion, ProgramType } from "~/types/application-form";

const router = useRouter();
const toast = useToast();

const authStore = useAuthStore();
const offeringStore = useScholarshipOfferingStore();

const isLoading = ref(false);
const isCheckingApplications = ref(true);
const loadError = ref<string | null>(null);

const appliedOfferings = ref<string[]>([]);

// PUBLISHED APPLICATION FORMS
const publishedForms = ref<Record<string, FormVersion | null>>({});

// FORM LOADING ERRORS
const formErrors = ref<Partial<Record<string, string>>>({});

// AUTHENTICATED STUDENT
const studentId = computed(() => authStore.currentAuth?.student?.id || "");

// ACTIVE AND NON-ARCHIVED OFFERINGS
const availableOfferings = computed(() =>
	offeringStore.offerings.filter(
		(offering) =>
			offering.isActive === true &&
			offering.isArchived === false &&
			!!offering.scholarshipProgramId,
	),
);

// LOCAL APPLICATION STORAGE KEY
function getApplicationKey(offeringId: string): string {
	return `scholarship-applied:${studentId.value}:${offeringId}`;
}

// LOAD LOCALLY RECORDED APPLICATIONS
function loadAppliedOfferings() {
	if (!studentId.value) {
		appliedOfferings.value = [];
		return;
	}

	try {
		appliedOfferings.value = offeringStore.offerings
			.filter((offering) => {
				const key = getApplicationKey(offering.id);

				return localStorage.getItem(key) === "true";
			})
			.map((offering) => offering.id);
	} catch {
		appliedOfferings.value = [];
	}
}

// CHECK APPLICATION STATUS
function hasApplied(offering: ScholarshipOffering): boolean {
	return appliedOfferings.value.includes(offering.id);
}

// FETCH LATEST PUBLISHED FORM
async function loadPublishedForm(offering: ScholarshipOffering) {
	try {
		const response = await applicationFormService.index(offering.id);

		const versions = [...response.data].sort((a, b) => b.version - a.version);

		publishedForms.value[offering.id] = versions[0] ?? null;

		formErrors.value[offering.id] = undefined;
	} catch (error) {
		publishedForms.value[offering.id] = null;

		formErrors.value[offering.id] = parseApiError(
			error,
			"Unable to load application form.",
		).message;
	}
}

// FETCH ALL AVAILABLE APPLICATION FORMS
async function loadPublishedForms() {
	publishedForms.value = {};
	formErrors.value = {};

	await Promise.all(availableOfferings.value.map((offering) => loadPublishedForm(offering)));
}

// FETCH SCHOLARSHIP OFFERINGS
async function loadScholarships() {
	if (isLoading.value) return;

	isLoading.value = true;
	isCheckingApplications.value = true;
	loadError.value = null;

	try {
		// VERIFY AUTHENTICATED STUDENT
		if (!authStore.currentAuth?.student?.id) {
			await authStore.getUser();
		}

		if (!authStore.currentAuth?.student?.id) {
			throw new Error("Unable to identify the student. Please log in again.");
		}

		// FETCH OFFERINGS
		const success = await offeringStore.getOfferings({
			page: 1,
			perPage: 100,
		});

		if (!success) {
			throw new Error(offeringStore.errorMessage || "Failed to load scholarship offerings.");
		}

		// LOAD APPLICATION STATUS
		loadAppliedOfferings();

		// LOAD PUBLISHED FORMS
		await loadPublishedForms();
	} catch (error) {
		loadError.value = parseApiError(error, "Unable to load scholarship offerings.").message;
	} finally {
		isCheckingApplications.value = false;
		isLoading.value = false;
	}
}

onMounted(loadScholarships);

// GET PUBLISHED FORM
function getPublishedForm(offering: ScholarshipOffering): FormVersion | null {
	return publishedForms.value[offering.id] ?? null;
}

// IDENTIFY PROGRAM TYPE DYNAMICALLY
function getProgramType(offering: ScholarshipOffering): ProgramType | null {
	const form = getPublishedForm(offering);

	if (!form) return null;

	if (form.programType === "tes") {
		return "tes";
	}

	if (form.programType === "tdp") {
		return "tdp";
	}

	return null;
}

// DISPLAY SCHOLARSHIP NAME
function getProgramName(offering: ScholarshipOffering): string {
	const type = getProgramType(offering);

	if (type === "tes") {
		return "Tertiary Education Subsidy (TES)";
	}

	if (type === "tdp") {
		return "Tulong Dunong Program (TDP)";
	}

	return "Scholarship Offering";
}

// CHECK IF FORM EXISTS
function hasPublishedForm(offering: ScholarshipOffering): boolean {
	return getPublishedForm(offering) !== null;
}

// CHECK IF FORM REQUEST FAILED
function hasFormError(offering: ScholarshipOffering): boolean {
	return !!formErrors.value[offering.id];
}

// CHECK IF STUDENT CAN APPLY
function canApply(offering: ScholarshipOffering): boolean {
	return (
		!isLoading.value &&
		!isCheckingApplications.value &&
		!!studentId.value &&
		!!offering.id &&
		offering.isActive === true &&
		offering.isArchived === false &&
		hasPublishedForm(offering) &&
		!hasFormError(offering) &&
		getProgramType(offering) !== null &&
		!hasApplied(offering)
	);
}

// DISPLAY OFFERING STATUS
function getStatusLabel(offering: ScholarshipOffering): string {
	if (hasApplied(offering)) {
		return "Already Applied";
	}

	if (hasFormError(offering)) {
		return "Form Loading Failed";
	}

	if (!hasPublishedForm(offering)) {
		return "Awaiting Application Form";
	}

	if (!getProgramType(offering)) {
		return "Unsupported Form";
	}

	return "Open for Application";
}

// STATUS BADGE COLORS
function getStatusClass(offering: ScholarshipOffering): string {
	if (hasApplied(offering)) {
		return "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-200";
	}

	if (hasFormError(offering)) {
		return "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300";
	}

	if (!hasPublishedForm(offering) || !getProgramType(offering)) {
		return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
	}

	return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900 dark:text-emerald-200";
}

// APPLY BUTTON LABEL
function getButtonLabel(offering: ScholarshipOffering): string {
	if (hasApplied(offering)) {
		return "Already Applied";
	}

	if (hasFormError(offering)) {
		return "Unable to Load Form";
	}

	if (!hasPublishedForm(offering)) {
		return "Form Not Yet Available";
	}

	const type = getProgramType(offering);

	if (!type) {
		return "Unsupported Application Form";
	}

	return `Apply for ${type.toUpperCase()}`;
}

// APPLY BUTTON ICON
function getButtonIcon(offering: ScholarshipOffering): string {
	if (hasApplied(offering)) {
		return "i-lucide-check-circle";
	}

	if (hasFormError(offering)) {
		return "i-lucide-circle-alert";
	}

	if (!hasPublishedForm(offering)) {
		return "i-lucide-clock";
	}

	if (!getProgramType(offering)) {
		return "i-lucide-file-warning";
	}

	return "i-lucide-arrow-right";
}

// FORMAT SCHOLARSHIP AMOUNT
function formatCurrency(value: string | number): string {
	const amount = Number(value);

	if (!Number.isFinite(amount)) return "—";

	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		minimumFractionDigits: 2,
	}).format(amount);
}

// CARD COLORS BASED ON PUBLISHED PROGRAM TYPE
function cardClasses(offering: ScholarshipOffering) {
	const type = getProgramType(offering);

	if (type === "tes") {
		return {
			card: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/20",
			icon: "bg-emerald-600 text-white",
		};
	}

	if (type === "tdp") {
		return {
			card: "border-blue-200 bg-blue-50/70 dark:border-blue-900 dark:bg-blue-950/20",
			icon: "bg-blue-600 text-white",
		};
	}

	return {
		card: "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900",
		icon: "bg-slate-600 text-white",
	};
}

// OPEN APPLICATION FORM
async function goToApplication(offering: ScholarshipOffering) {
	// REFRESH LOCAL APPLICATION STATUS
	loadAppliedOfferings();

	if (hasApplied(offering)) {
		toast.add({
			title: "Already Applied",
			description: "You have already submitted an application for this offering.",
			color: "warning",
		});

		return;
	}

	if (hasFormError(offering)) {
		toast.add({
			title: "Unable to Load Application Form",
			description: "Please refresh the scholarship offerings and try again.",
			color: "error",
		});

		return;
	}

	if (!hasPublishedForm(offering)) {
		toast.add({
			title: "Application Form Not Available",
			description: "The scholarship administrator has not yet published an application form.",
			color: "warning",
		});

		return;
	}

	if (!canApply(offering)) {
		toast.add({
			title: "Application Unavailable",
			description: "This scholarship offering is currently unavailable.",
			color: "warning",
		});

		return;
	}

	const type = getProgramType(offering);

	if (!type) return;

	await router.push({
		path: `/user/portal/${type}`,
		query: {
			offeringId: offering.id,
		},
	});
}
</script>

<template>
	<div class="w-full min-w-0 bg-slate-50 px-2 py-3 dark:bg-slate-950 sm:px-6 sm:py-6 lg:px-8">
		<div class="mx-auto w-full max-w-6xl space-y-4 sm:space-y-6">
			<!-- PAGE HEADER -->
			<div
				class="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-6 dark:bg-slate-900 dark:ring-slate-800"
			>
				<div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div class="flex min-w-0 items-start gap-3">
						<div
							class="shrink-0 rounded-lg bg-slate-900 p-2 text-white sm:p-3 dark:bg-white dark:text-slate-900"
						>
							<UIcon
								name="i-lucide-landmark"
								class="size-5 sm:size-6"
							/>
						</div>

						<div class="min-w-0">
							<h1 class="text-lg font-bold text-slate-900 sm:text-2xl dark:text-white">
								Scholarship Offerings
							</h1>

							<p class="mt-1 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
								Browse available scholarship offerings and submit your application.
							</p>
						</div>
					</div>

					<UButton
						icon="i-lucide-refresh-cw"
						color="neutral"
						variant="outline"
						:loading="isLoading"
						:disabled="isLoading"
						class="w-full justify-center sm:w-auto"
						@click="loadScholarships"
					>
						Refresh
					</UButton>
				</div>
			</div>

			<!-- ERROR STATE -->
			<UAlert
				v-if="loadError"
				color="error"
				variant="soft"
				icon="i-lucide-circle-alert"
				title="Unable to Load Scholarships"
				:description="loadError"
			/>

			<!-- LOADING STATE -->
			<div
				v-if="isLoading"
				class="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
			>
				<UCard
					v-for="n in 3"
					:key="n"
					class="min-w-0"
				>
					<div class="space-y-4">
						<div class="flex items-center gap-3">
							<USkeleton class="size-12 rounded-lg" />

							<div class="flex-1 space-y-2">
								<USkeleton class="h-5 w-3/4" />
								<USkeleton class="h-4 w-1/2" />
							</div>
						</div>

						<USkeleton class="h-6 w-32 rounded-full" />
						<USkeleton class="h-32 w-full rounded-lg" />
						<USkeleton class="h-4 w-3/4" />
						<USkeleton class="h-11 w-full rounded-lg" />
					</div>
				</UCard>
			</div>

			<!-- EMPTY STATE -->
			<div
				v-else-if="!loadError && availableOfferings.length === 0"
				class="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center sm:p-10 dark:border-slate-700 dark:bg-slate-900"
			>
				<UIcon
					name="i-lucide-calendar-x"
					class="mx-auto mb-3 size-10 text-slate-400 sm:size-12"
				/>

				<h2 class="text-base font-semibold sm:text-lg">No Available Scholarship Offerings</h2>

				<p class="mt-2 text-sm text-slate-500">
					There are currently no active scholarship offerings available for application.
				</p>
			</div>

			<!-- SCHOLARSHIP CARDS -->
			<div
				v-else-if="!loadError"
				class="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3"
			>
				<UCard
					v-for="offering in availableOfferings"
					:key="offering.id"
					:class="[
						'flex min-w-0 flex-col border shadow-sm transition-shadow hover:shadow-md',
						cardClasses(offering).card,
					]"
					:ui="{
						body: 'flex flex-1 flex-col p-4 sm:p-5',
					}"
				>
					<div class="flex flex-1 flex-col gap-4 sm:gap-5">
						<!-- SCHOLARSHIP TITLE -->
						<div class="flex min-w-0 items-start gap-3">
							<div :class="['shrink-0 rounded-lg p-3', cardClasses(offering).icon]">
								<UIcon
									name="i-lucide-graduation-cap"
									class="size-5 sm:size-6"
								/>
							</div>

							<div class="min-w-0 flex-1">
								<h2
									class="break-words text-base font-bold leading-snug text-slate-900 sm:text-lg dark:text-white"
								>
									{{ getProgramName(offering) }}
								</h2>

								<p class="mt-1 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
									School Year {{ offering.schoolYear }}
								</p>
							</div>
						</div>

						<!-- APPLICATION STATUS -->
						<div class="flex flex-wrap items-center justify-between gap-2">
							<span
								:class="['rounded-full px-3 py-1 text-xs font-medium', getStatusClass(offering)]"
							>
								{{ getStatusLabel(offering) }}
							</span>

							<span class="text-xs font-medium text-slate-500"> SY {{ offering.schoolYear }} </span>
						</div>

						<!-- SCHOLARSHIP BENEFITS -->
						<div
							class="min-w-0 rounded-lg bg-white/80 p-3 ring-1 ring-slate-200 sm:p-4 dark:bg-slate-900/70 dark:ring-slate-800"
						>
							<p class="text-xs text-slate-500">Amount Per Semester</p>

							<p class="mt-1 break-words text-xl font-bold text-emerald-600 dark:text-emerald-400">
								{{ formatCurrency(offering.amountPerSemester) }}
							</p>

							<div
								v-if="Number(offering.pwdAdditional) > 0"
								class="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700"
							>
								<p class="text-xs text-slate-500">PWD Additional Assistance</p>

								<p class="break-words font-semibold text-slate-900 dark:text-white">
									{{ formatCurrency(offering.pwdAdditional) }}
								</p>
							</div>
						</div>

						<!-- OFFERING DETAILS -->
						<div class="space-y-2 text-sm text-slate-600 dark:text-slate-300">
							<div class="flex items-center gap-2">
								<UIcon
									name="i-lucide-calendar"
									class="size-4 shrink-0"
								/>

								<span> School Year: {{ offering.schoolYear }} </span>
							</div>

							<div class="flex items-center gap-2">
								<UIcon
									name="i-lucide-check-circle"
									class="size-4 shrink-0 text-emerald-600"
								/>

								<span>Active scholarship offering</span>
							</div>

							<div
								v-if="hasPublishedForm(offering)"
								class="flex items-center gap-2"
							>
								<UIcon
									name="i-lucide-file-check"
									class="size-4 shrink-0 text-emerald-600"
								/>

								<span> Application Form Available </span>
							</div>

							<div
								v-if="hasApplied(offering)"
								class="flex items-center gap-2"
							>
								<UIcon
									name="i-lucide-check-circle"
									class="size-4 shrink-0 text-emerald-600"
								/>

								<span>Application submitted</span>
							</div>
						</div>

						<!-- FORM NOT PUBLISHED -->
						<div
							v-if="!hasApplied(offering) && !hasPublishedForm(offering) && !hasFormError(offering)"
							class="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
						>
							<UIcon
								name="i-lucide-info"
								class="mt-0.5 size-4 shrink-0"
							/>

							<p>The application form has not been published yet. Please check again later.</p>
						</div>

						<!-- FORM REQUEST FAILED -->
						<div
							v-if="!hasApplied(offering) && hasFormError(offering)"
							class="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
						>
							<UIcon
								name="i-lucide-circle-alert"
								class="mt-0.5 size-4 shrink-0"
							/>

							<p>
								Unable to load the application form. Please use the Refresh button to try again.
							</p>
						</div>

						<!-- APPLY BUTTON -->
						<div class="mt-auto pt-2">
							<UButton
								block
								size="lg"
								class="min-h-11 w-full justify-center whitespace-normal text-center"
								:icon="getButtonIcon(offering)"
								:color="canApply(offering) ? 'success' : 'neutral'"
								:disabled="!canApply(offering)"
								@click="goToApplication(offering)"
							>
								{{ getButtonLabel(offering) }}
							</UButton>
						</div>
					</div>
				</UCard>
			</div>

			<!-- BOTTOM SPACING -->
			<div class="h-4 sm:h-6" />
		</div>
	</div>
</template>
