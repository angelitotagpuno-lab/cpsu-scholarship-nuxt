<script setup lang="ts">
import { ref, computed, watch } from "vue";

import DynamicFormRenderer from "./DynamicFormRenderer.vue";

import { useAuthStore } from "~/stores/auth.store";
import { useCourseStore } from "~/stores/course.store";
import { useScholarshipOfferingStore } from "~/stores/scholarship-offering.store";
import { useApplicationFormStore } from "~/stores/application-form.store";
import { useStudentApplicationStore } from "~/stores/student-application.store";
import { useVersionedFormStore } from "~/stores/versioned-form.store";

import type { ProgramType } from "~/types/application-form";
import type { Application } from "~/types/application";

const props = defineProps<{
	programType: ProgramType;
}>();

const route = useRoute();
const toast = useToast();

const authStore = useAuthStore();
const courseStore = useCourseStore();
const offeringStore = useScholarshipOfferingStore();
const applicationFormStore = useApplicationFormStore();
const applicationStore = useStudentApplicationStore();
const formStore = useVersionedFormStore();

const isInitializing = ref(true);
const initializationError = ref("");
const formError = ref("");
const errors = ref<Record<string, string>>({});
const submittedApplication = ref<Application | null>(null);

const currentStep = ref(1);

let initializationRequest = 0;

const offeringId = computed(() => {
	const value = route.query.offeringId;

	return typeof value === "string" ? value : "";
});

const studentId = computed(() => authStore.currentAuth?.student?.id || "");

const studentNumber = computed(() => authStore.currentAuth?.student?.studentNumber || "");

const isTes = computed(() => props.programType === "tes");

const programName = computed(() =>
	isTes.value ? "Tertiary Education Subsidy (TES)" : "Tulong Dunong Program (TDP)",
);

const steps = computed(() => [
	{
		key: "student",
		title: "Student Information",
		icon: "i-lucide-user-round",
	},
	{
		key: "address",
		title: "Address Information",
		icon: "i-lucide-map-pin",
	},
	...(isTes.value
		? [
				{
					key: "mother",
					title: "Mother's Information",
					icon: "i-lucide-users",
				},
			]
		: []),
	{
		key: "additional",
		title: "Additional Information",
		icon: "i-lucide-clipboard-list",
	},
	{
		key: "review",
		title: "Review Application",
		icon: "i-lucide-file-check",
	},
]);

const activeStep = computed(() => steps.value[currentStep.value - 1]?.key);

const progress = computed(() => (currentStep.value / steps.value.length) * 100);

const genderOptions = [
	{ label: "Male", value: "male" },
	{ label: "Female", value: "female" },
];

const yearOptions = [
	{ label: "1st Year", value: "1" },
	{ label: "2nd Year", value: "2" },
	{ label: "3rd Year", value: "3" },
	{ label: "4th Year", value: "4" },
];

const courseOptions = computed(() =>
	courseStore.courses.map((course) => ({
		label: course.major ? `${course.name} - ${course.major}` : course.name,
		value: course.id,
	})),
);

const selectedCourse = computed(
	() =>
		courseOptions.value.find((course) => course.value === formStore.student.courseId)?.label ||
		"Not selected",
);

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function initialize() {
	const request = ++initializationRequest;
	const selectedOfferingId = offeringId.value;

	isInitializing.value = true;
	initializationError.value = "";
	formError.value = "";
	errors.value = {};
	submittedApplication.value = null;
	currentStep.value = 1;

	formStore.reset();
	applicationStore.reset();

	try {
		if (!uuidRegex.test(selectedOfferingId)) {
			throw new Error("Please select a valid scholarship offering.");
		}

		if (!authStore.currentAuth?.student?.id) {
			await authStore.getUser();
		}

		if (request !== initializationRequest) return;

		if (!authStore.isAuthenticated || !authStore.isStudent) {
			await navigateTo("/user-login");
			return;
		}

		if (!studentId.value || !uuidRegex.test(studentId.value)) {
			throw new Error("Your student profile is unavailable. Please contact the administrator.");
		}

		// VERIFY OFFERING
		const loaded = await offeringStore.getOfferings({
			page: 1,
			perPage: 100,
		});

		if (request !== initializationRequest) return;

		if (!loaded) {
			throw new Error(offeringStore.errorMessage || "Unable to load scholarship offerings.");
		}

		const offering = offeringStore.offerings.find((item) => item.id === selectedOfferingId);

		if (!offering) {
			throw new Error("Scholarship offering was not found.");
		}

		if (offering.isArchived) {
			throw new Error("This scholarship offering has been archived.");
		}

		if (!offering.isActive) {
			throw new Error("This scholarship offering is closed.");
		}

		// FETCH PUBLISHED FORM
		const success = await applicationFormStore.fetchVersions(selectedOfferingId);

		if (request !== initializationRequest) return;

		if (!success) {
			throw new Error(applicationFormStore.error?.message || "Unable to load application form.");
		}

		const version = applicationFormStore.selected;

		if (!version) {
			throw new Error(
				"Application form is not configured. Please contact the scholarship administrator.",
			);
		}

		if (version.programType !== props.programType) {
			throw new Error("The published application form does not match this scholarship program.");
		}

		// PIN THE SELECTED VERSION
		formStore.initialize(version);

		// LOAD COURSES
		await courseStore.getCourses({
			page: 1,
			perPage: 100,
		});

		if (request !== initializationRequest) return;

		if (courseStore.errorMessage) {
			throw new Error(courseStore.errorMessage);
		}

		if (!courseStore.courses.length) {
			throw new Error("No courses are currently available.");
		}
	} catch (error) {
		if (request === initializationRequest) {
			initializationError.value =
				error instanceof Error ? error.message : "Unable to initialize application.";
		}
	} finally {
		if (request === initializationRequest) {
			isInitializing.value = false;
		}
	}
}

function getStepErrors(step: string | undefined) {
	const validation = formStore.validate();

	return Object.fromEntries(
		Object.entries(validation).filter(([key]) => {
			if (step === "address") {
				return key.startsWith("addresses.");
			}

			if (step === "mother") {
				return key.startsWith("parents.");
			}

			if (step === "additional") {
				return key.startsWith("answers.");
			}

			if (step === "student") {
				return (
					!key.startsWith("addresses.") &&
					!key.startsWith("parents.") &&
					!key.startsWith("answers.")
				);
			}

			return true;
		}),
	);
}

function nextStep() {
	formError.value = "";
	errors.value = getStepErrors(activeStep.value);

	if (Object.keys(errors.value).length) {
		toast.add({
			title: "Incomplete Information",
			description: "Please complete the required fields.",
			color: "warning",
		});

		return;
	}

	if (currentStep.value < steps.value.length) {
		currentStep.value++;
	}
}

function previousStep() {
	if (currentStep.value > 1) {
		currentStep.value--;
	}
}

function showFirstErrorStep() {
	const keys = Object.keys(errors.value);

	let target = "student";

	if (keys.some((key) => key.startsWith("addresses."))) {
		target = "address";
	} else if (keys.some((key) => key.startsWith("parents."))) {
		target = "mother";
	} else if (keys.some((key) => key.startsWith("answers."))) {
		target = "additional";
	}

	const index = steps.value.findIndex((step) => step.key === target);

	if (index >= 0) {
		currentStep.value = index + 1;
	}
}

async function submitApplication() {
	if (applicationStore.isSubmitting || submittedApplication.value) {
		return;
	}

	formError.value = "";
	errors.value = formStore.validate();

	if (Object.keys(errors.value).length) {
		showFirstErrorStep();

		formError.value = "Please complete all required information.";
		return;
	}

	if (!studentId.value || !authStore.isStudent) {
		formError.value = "Your student session is unavailable.";
		return;
	}

	try {
		const payload = formStore.buildPayload(studentId.value, offeringId.value);

		const success = await applicationStore.submitApplication(payload);

		if (!success) {
			formError.value = applicationStore.errorMessage || "Unable to submit application.";

			errors.value = Object.fromEntries(
				applicationStore.fieldErrors.map((error) => [error.field, error.message]),
			);

			if (Object.keys(errors.value).length) {
				showFirstErrorStep();
			}

			return;
		}

		submittedApplication.value = applicationStore.application;

		// LOCAL DISPLAY HINT ONLY.
		// The backend remains responsible for duplicate prevention.
		try {
			localStorage.setItem(`scholarship-applied:${studentId.value}:${payload.offeringId}`, "true");
		} catch {
			// Storage failure must not invalidate a successful submission.
		}

		toast.add({
			title: "Application Submitted",
			description: "Your application is now pending review.",
			color: "success",
		});
	} catch (error) {
		formError.value = error instanceof Error ? error.message : "Unable to submit application.";
	}
}

function displayAnswer(key: string) {
	const value = formStore.answers[key];

	if (value === true) return "Yes";
	if (value === false) return "No";

	return value || "Not provided";
}

watch(
	offeringId,
	() => {
		void initialize();
	},
	{ immediate: true },
);
</script>

<template>
	<div class="min-h-screen bg-slate-50 p-4 md:p-6 dark:bg-slate-950">
		<div class="mx-auto max-w-5xl space-y-6">
			<!-- PAGE HEADER -->
			<div
				class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
			>
				<UButton
					to="/user/scholarships"
					icon="i-lucide-arrow-left"
					color="neutral"
					variant="ghost"
					size="sm"
					class="mb-3"
				>
					Back to Scholarships
				</UButton>

				<div class="flex items-center gap-4">
					<div
						class="rounded-xl bg-emerald-100 p-3 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400"
					>
						<UIcon
							name="i-lucide-graduation-cap"
							class="size-7"
						/>
					</div>

					<div>
						<h1 class="text-xl font-bold text-slate-900 dark:text-white">
							{{ programName }}
						</h1>

						<p class="text-sm text-slate-500">Scholarship Application Form</p>
					</div>
				</div>
			</div>

			<!-- LOADING -->
			<UCard v-if="isInitializing">
				<div class="flex flex-col items-center gap-3 py-12">
					<UIcon
						name="i-lucide-loader-circle"
						class="size-8 animate-spin text-emerald-600"
					/>

					<p class="text-sm text-slate-500">Loading application form...</p>
				</div>
			</UCard>

			<!-- INITIALIZATION ERROR -->
			<UCard v-else-if="initializationError">
				<div class="space-y-4">
					<UAlert
						color="warning"
						variant="soft"
						icon="i-lucide-alert-circle"
						title="Application Unavailable"
						:description="initializationError"
					/>

					<div class="flex flex-wrap gap-2">
						<UButton
							color="neutral"
							variant="outline"
							icon="i-lucide-refresh-cw"
							@click="initialize"
						>
							Try Again
						</UButton>

						<UButton to="/user/scholarships"> View Scholarships </UButton>
					</div>
				</div>
			</UCard>

			<!-- SUCCESS CONFIRMATION -->
			<UCard v-else-if="submittedApplication">
				<div class="space-y-5 py-8 text-center">
					<div
						class="mx-auto flex size-20 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950"
					>
						<UIcon
							name="i-lucide-check-circle"
							class="size-12 text-emerald-600"
						/>
					</div>

					<h2 class="text-2xl font-bold">Application Submitted Successfully</h2>

					<p class="text-sm text-slate-500">
						Your application has been received and is awaiting review.
					</p>

					<div
						class="mx-auto max-w-lg space-y-3 rounded-lg bg-slate-50 p-5 text-left dark:bg-slate-800"
					>
						<div>
							<p class="text-xs text-slate-500">Application Reference</p>

							<p class="break-all text-sm font-medium">
								{{ submittedApplication.id }}
							</p>
						</div>

						<div>
							<p class="text-xs text-slate-500">Applicant</p>

							<p class="font-medium">
								{{ submittedApplication.firstName }}
								{{ submittedApplication.lastName }}
							</p>
						</div>

						<div>
							<p class="mb-1 text-xs text-slate-500">Status at Submission</p>

							<UBadge
								color="warning"
								variant="soft"
							>
								{{ submittedApplication.status }}
							</UBadge>
						</div>
					</div>

					<UButton
						to="/user/scholarships"
						icon="i-lucide-arrow-left"
					>
						Back to Scholarships
					</UButton>
				</div>
			</UCard>

			<!-- APPLICATION FORM -->
			<template v-else-if="formStore.formVersion">
				<!-- PROGRESS -->
				<UCard>
					<div class="mb-4 flex items-center justify-between">
						<div>
							<p class="text-sm font-semibold">Step {{ currentStep }} of {{ steps.length }}</p>

							<p class="text-xs text-slate-500">Form Version {{ formStore.formVersion.version }}</p>
						</div>

						<UBadge
							color="success"
							variant="soft"
						>
							{{ Math.round(progress) }}%
						</UBadge>
					</div>

					<UProgress :model-value="progress" />

					<div class="mt-5 grid grid-cols-2 gap-3 md:flex md:justify-between">
						<div
							v-for="(step, index) in steps"
							:key="step.key"
							class="flex items-center gap-2 text-xs"
							:class="
								index + 1 <= currentStep ? 'font-semibold text-emerald-600' : 'text-slate-400'
							"
						>
							<UIcon
								:name="step.icon"
								class="size-4"
							/>

							{{ step.title }}
						</div>
					</div>
				</UCard>

				<UAlert
					v-if="formError"
					color="error"
					variant="soft"
					icon="i-lucide-alert-circle"
					title="Application Error"
					:description="formError"
				/>

				<UCard>
					<template #header>
						<h2 class="text-lg font-semibold">
							{{ steps[currentStep - 1]?.title }}
						</h2>
					</template>

					<!-- STEP: STUDENT INFORMATION -->
					<div
						v-if="activeStep === 'student'"
						class="grid grid-cols-1 gap-5 md:grid-cols-2"
					>
						<UFormField label="Student Number">
							<UInput
								:model-value="studentNumber"
								disabled
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="First Name"
							required
							:error="errors.firstName"
						>
							<UInput
								v-model="formStore.student.firstName"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Last Name"
							required
							:error="errors.lastName"
						>
							<UInput
								v-model="formStore.student.lastName"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Middle Name"
							:required="isTes"
							:error="errors.middleName"
						>
							<UInput
								v-model="formStore.student.middleName"
								:placeholder="isTes ? 'N/A if not applicable' : 'Optional'"
								class="w-full"
							/>
						</UFormField>

						<UFormField label="Extension Name">
							<UInput
								v-model="formStore.student.extName"
								placeholder="Jr., Sr., III"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Gender"
							required
							:error="errors.gender"
						>
							<USelect
								v-model="formStore.student.gender"
								:items="genderOptions"
								placeholder="Select gender"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Birthdate"
							required
							:error="errors.birthdate"
						>
							<UInput
								v-model="formStore.student.birthdate"
								type="date"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Course"
							required
							:error="errors.courseId"
						>
							<USelect
								v-model="formStore.student.courseId"
								:items="courseOptions"
								placeholder="Select course"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Year Level"
							required
							:error="errors.yearLevel"
						>
							<USelect
								v-model="formStore.student.yearLevel"
								:items="yearOptions"
								placeholder="Select year level"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Email Address"
							required
							:error="errors.email"
						>
							<UInput
								v-model="formStore.student.email"
								type="email"
								icon="i-lucide-mail"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Contact Number"
							required
							:error="errors.contactNumber"
						>
							<UInput
								v-model="formStore.student.contactNumber"
								type="tel"
								icon="i-lucide-phone"
								placeholder="09XXXXXXXXX"
								class="w-full"
							/>
						</UFormField>
					</div>

					<!-- STEP: ADDRESS -->
					<div
						v-else-if="activeStep === 'address'"
						class="grid grid-cols-1 gap-5 md:grid-cols-2"
					>
						<h3 class="font-semibold md:col-span-2">Permanent Address</h3>

						<UFormField
							label="Province"
							required
							:error="errors['addresses.0.province']"
						>
							<UInput
								v-model="formStore.address.province"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="City / Municipality"
							required
							:error="errors['addresses.0.cityMunicipality']"
						>
							<UInput
								v-model="formStore.address.cityMunicipality"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="Barangay"
							:required="isTes"
							:error="errors['addresses.0.barangay']"
						>
							<UInput
								v-model="formStore.address.barangay"
								class="w-full"
							/>
						</UFormField>

						<UFormField label="Street / Purok">
							<UInput
								v-model="formStore.address.street"
								class="w-full"
							/>
						</UFormField>

						<UFormField
							label="ZIP Code"
							required
							:error="errors['addresses.0.zipCode']"
						>
							<UInput
								v-model="formStore.address.zipCode"
								inputmode="numeric"
								class="w-full"
							/>
						</UFormField>
					</div>

					<!-- STEP: TES MOTHER INFORMATION -->
					<div
						v-else-if="activeStep === 'mother'"
						class="space-y-5"
					>
						<UAlert
							color="info"
							variant="soft"
							icon="i-lucide-info"
							title="Mother's Maiden Name"
							description="Please provide your mother's given name and maiden surname."
						/>

						<div class="grid grid-cols-1 gap-5 md:grid-cols-2">
							<UFormField
								label="Mother's Given Name"
								required
								:error="errors['parents.0.firstName']"
							>
								<UInput
									v-model="formStore.mother.firstName"
									class="w-full"
								/>
							</UFormField>

							<UFormField
								label="Mother's Maiden Surname"
								required
								:error="errors['parents.0.lastName']"
							>
								<UInput
									v-model="formStore.mother.lastName"
									class="w-full"
								/>
							</UFormField>

							<UFormField label="Mother's Middle Name">
								<UInput
									v-model="formStore.mother.middleName"
									class="w-full"
								/>
							</UFormField>
						</div>
					</div>

					<!-- STEP: DYNAMIC FORM -->
					<DynamicFormRenderer
						v-else-if="activeStep === 'additional'"
						v-model="formStore.answers"
						:definition="formStore.formVersion.definition"
						:errors="errors"
						:disabled="applicationStore.isSubmitting"
					/>

					<!-- STEP: REVIEW -->
					<div
						v-else-if="activeStep === 'review'"
						class="space-y-5"
					>
						<UAlert
							color="info"
							variant="soft"
							icon="i-lucide-file-check"
							title="Review Your Application"
							description="Make sure all information is correct before submitting. Submitted applications cannot currently be edited."
						/>

						<div class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
							<h3 class="mb-4 font-semibold">Student Information</h3>

							<div class="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
								<div>
									<p class="text-slate-500">Full Name</p>

									<p class="font-medium">
										{{ formStore.student.firstName }}
										{{ formStore.student.middleName }}
										{{ formStore.student.lastName }}
										{{ formStore.student.extName }}
									</p>
								</div>

								<div>
									<p class="text-slate-500">Course</p>
									<p>{{ selectedCourse }}</p>
								</div>

								<div>
									<p class="text-slate-500">Year Level</p>
									<p>{{ formStore.student.yearLevel }}</p>
								</div>

								<div>
									<p class="text-slate-500">Gender</p>
									<p class="capitalize">{{ formStore.student.gender }}</p>
								</div>

								<div>
									<p class="text-slate-500">Birthdate</p>
									<p>{{ formStore.student.birthdate }}</p>
								</div>

								<div>
									<p class="text-slate-500">Email</p>
									<p>{{ formStore.student.email }}</p>
								</div>

								<div>
									<p class="text-slate-500">Contact Number</p>
									<p>{{ formStore.student.contactNumber }}</p>
								</div>
							</div>
						</div>

						<div class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
							<h3 class="mb-3 font-semibold">Permanent Address</h3>

							<p class="text-sm">
								{{
									[
										formStore.address.street,
										formStore.address.barangay,
										formStore.address.cityMunicipality,
										formStore.address.province,
										formStore.address.zipCode,
									]
										.filter(Boolean)
										.join(", ")
								}}
							</p>
						</div>

						<div
							v-if="isTes"
							class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800"
						>
							<h3 class="mb-3 font-semibold">Mother's Information</h3>

							<p class="text-sm">
								{{ formStore.mother.firstName }}
								{{ formStore.mother.middleName }}
								{{ formStore.mother.lastName }}
							</p>
						</div>

						<div class="rounded-lg bg-slate-50 p-4 dark:bg-slate-800">
							<h3 class="mb-4 font-semibold">Additional Information</h3>

							<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
								<div
									v-for="field in formStore.formVersion.definition.fields"
									:key="field.key"
									class="text-sm"
								>
									<p class="text-slate-500">
										{{ field.label }}
									</p>

									<p class="break-words font-medium">
										{{ displayAnswer(field.key) }}
									</p>
								</div>
							</div>
						</div>
					</div>

					<!-- NAVIGATION BUTTONS -->
					<template #footer>
						<div class="flex items-center justify-between gap-3">
							<UButton
								color="neutral"
								variant="outline"
								icon="i-lucide-arrow-left"
								:disabled="currentStep === 1 || applicationStore.isSubmitting"
								@click="previousStep"
							>
								Previous
							</UButton>

							<UButton
								v-if="currentStep < steps.length"
								trailing-icon="i-lucide-arrow-right"
								@click="nextStep"
							>
								Next
							</UButton>

							<UButton
								v-else
								color="success"
								icon="i-lucide-send"
								:loading="applicationStore.isSubmitting"
								:disabled="applicationStore.isSubmitting"
								@click="submitApplication"
							>
								Submit Application
							</UButton>
						</div>
					</template>
				</UCard>
			</template>
		</div>
	</div>
</template>
