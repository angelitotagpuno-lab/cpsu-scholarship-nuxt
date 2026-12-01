<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";

import { useAnalyticsStore } from "~/stores/analytics.store";
import { applicationService } from "~/services/application.service";
import { parseApiError } from "~/utils/api-error";

import type { AnalyticsMetric } from "~/types/analytics";

const analytics = useAnalyticsStore();

const question = ref("");

const totalApplications = ref<number | null>(null);
const totalApplicationsError = ref<string | null>(null);

const isRefreshing = ref(false);

const conversationContainer = ref<HTMLElement | null>(null);

/* =========================
	 SUMMARY CARDS
========================= */

const cards = computed(() => [
	{
		label: "Registered Students",
		description: "Students registered in the system",
		metric: "total_students" as const,
		icon: "i-lucide-users",
		color: "text-blue-600 dark:text-blue-400",
		background: "bg-blue-50 dark:bg-blue-950/40",
	},
	{
		label: "Pending Applications",
		description: "Applications reported as pending",
		metric: "pending_applications" as const,
		icon: "i-lucide-clock-3",
		color: "text-amber-600 dark:text-amber-400",
		background: "bg-amber-50 dark:bg-amber-950/40",
	},
	{
		label: "Approved Applications",
		description: "Applications that have been approved",
		metric: "approved_applications" as const,
		icon: "i-lucide-clipboard-check",
		color: "text-emerald-600 dark:text-emerald-400",
		background: "bg-emerald-50 dark:bg-emerald-950/40",
	},
	{
		label: "Approved Scholars",
		description: "Students recognized as scholars",
		metric: "approved_scholars" as const,
		icon: "i-lucide-graduation-cap",
		color: "text-violet-600 dark:text-violet-400",
		background: "bg-violet-50 dark:bg-violet-950/40",
	},
]);

/* =========================
	 SUGGESTED QUESTIONS
========================= */

const suggestedQuestions = [
	"How many applications are pending?",
	"How many applications have been approved?",
	"How many approved scholars are there?",
	"How many students are registered?",
	"How many applications are under review?",
];

/* =========================
	 LOADING STATE
========================= */

const isOverviewLoading = computed(
	() => isRefreshing.value || analytics.isLoading || analytics.isLoadingMetrics,
);

const overviewError = computed(() => analytics.errorMessage || totalApplicationsError.value);

/* =========================
	 FETCH TOTAL APPLICATIONS
========================= */

async function loadTotalApplications() {
	totalApplications.value = null;
	totalApplicationsError.value = null;

	try {
		const response = await applicationService.index({
			page: 1,
			perPage: 1,
			sort: "createdAt",
			order: "desc",
		});

		const total = response.meta?.total;

		if (typeof total === "number" && Number.isFinite(total) && total >= 0) {
			totalApplications.value = total;
		} else {
			totalApplicationsError.value = "Total application count is unavailable.";
		}
	} catch (error) {
		totalApplicationsError.value = parseApiError(
			error,
			"Unable to load total applications.",
		).message;
	}
}

/* =========================
	 LOAD ANALYTICS
========================= */

async function loadAnalytics() {
	if (isOverviewLoading.value) return;

	isRefreshing.value = true;

	analytics.clearStatistics();

	totalApplications.value = null;
	totalApplicationsError.value = null;

	try {
		await Promise.all([
			loadTotalApplications(),

			(async () => {
				const success = await analytics.fetchMetrics();

				if (success) {
					await analytics.fetchStatistics();
				}
			})(),
		]);
	} finally {
		isRefreshing.value = false;
	}
}

/* =========================
	 FORMAT METRIC VALUES
========================= */

function getMetricValue(metric: AnalyticsMetric): string {
	const result = analytics.results[metric]?.result;

	if (!result) return "—";

	const value = result.value ?? result.total ?? result.count;

	if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
		return "—";
	}

	return value.toLocaleString("en-PH");
}

/* =========================
	 SCROLL CONVERSATION
========================= */

async function scrollToBottom() {
	await nextTick();

	const container = conversationContainer.value;

	if (container) {
		container.scrollTop = container.scrollHeight;
	}
}

/* =========================
	 SEND QUESTION
========================= */

async function sendQuestion(message?: string) {
	const text = (message ?? question.value).trim();

	if (!text || analytics.isChatting) return;

	const request = analytics.askAnalytics(text);

	await scrollToBottom();

	const success = await request;

	if (success) {
		question.value = "";
	}

	await scrollToBottom();
}

/* =========================
	 CLEAR CONVERSATION
========================= */

function clearConversation() {
	if (analytics.isChatting) return;

	analytics.clearChat();

	question.value = "";
}

/* =========================
	 INITIAL LOAD
========================= */

onMounted(async () => {
	await loadAnalytics();
	await scrollToBottom();
});
</script>

<template>
	<div class="min-w-0 space-y-6">
		<!-- HEADER -->
		<div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<div class="flex min-w-0 items-center gap-2">
				<div
					class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/30"
				>
					<UIcon
						name="i-lucide-chart-no-axes-combined"
						class="size-5 text-emerald-600 dark:text-emerald-400"
					/>
				</div>

				<div>
					<h2 class="text-lg font-bold text-slate-900 dark:text-white">Scholarship Overview</h2>

					<p class="text-sm text-slate-500 dark:text-slate-400">
						Stay informed about student applications and scholarship progress.
					</p>
				</div>
			</div>

			<UButton
				label="Refresh Overview"
				icon="i-lucide-refresh-cw"
				color="neutral"
				variant="outline"
				class="justify-center"
				:loading="isOverviewLoading"
				:disabled="isOverviewLoading"
				@click="loadAnalytics"
			/>
		</div>

		<!-- SUMMARY CARDS -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
			<!-- TOTAL APPLICATIONS -->
			<UCard class="min-w-0 shadow-sm">
				<div class="space-y-3">
					<div
						class="flex size-11 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40"
					>
						<UIcon
							name="i-lucide-files"
							class="size-6 text-emerald-600 dark:text-emerald-400"
						/>
					</div>

					<div>
						<p class="text-sm font-medium text-slate-500 dark:text-slate-400">Total Applications</p>

						<USkeleton
							v-if="isOverviewLoading"
							class="mt-2 h-9 w-20"
						/>

						<p
							v-else
							class="mt-1 break-words text-3xl font-bold text-slate-900 dark:text-white"
						>
							{{ totalApplications?.toLocaleString("en-PH") ?? "—" }}
						</p>

						<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
							Scholarship applications received
						</p>
					</div>
				</div>
			</UCard>

			<!-- ANALYTICS CARDS -->
			<UCard
				v-for="card in cards"
				:key="card.metric"
				class="min-w-0 shadow-sm"
			>
				<div class="space-y-3">
					<div
						class="flex size-11 items-center justify-center rounded-xl"
						:class="card.background"
					>
						<UIcon
							:name="card.icon"
							class="size-6"
							:class="card.color"
						/>
					</div>

					<div>
						<p class="text-sm font-medium text-slate-500 dark:text-slate-400">
							{{ card.label }}
						</p>

						<USkeleton
							v-if="isOverviewLoading"
							class="mt-2 h-9 w-20"
						/>

						<p
							v-else
							class="mt-1 break-words text-3xl font-bold text-slate-900 dark:text-white"
						>
							{{ getMetricValue(card.metric) }}
						</p>

						<p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
							{{ card.description }}
						</p>
					</div>
				</div>
			</UCard>
		</div>

		<!-- LOADING ERROR -->
		<UAlert
			v-if="overviewError && !isOverviewLoading"
			icon="i-lucide-info"
			title="Some information is temporarily unavailable"
			:description="overviewError"
			color="warning"
			variant="soft"
		/>

		<!-- APPLICATION STATUS INFORMATION -->
		<div
			class="flex items-start gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
		>
			<UIcon
				name="i-lucide-info"
				class="mt-0.5 size-4 shrink-0"
			/>

			<p>
				Statistics are based on backend scholarship records. Eligibility recommendations may move
				applications to Under Review, but final approval remains a manual administrative decision.
			</p>
		</div>

		<!-- SCHOLARSHIP ASSISTANT -->
		<UCard class="min-w-0 shadow-sm">
			<div class="space-y-5">
				<!-- ASSISTANT HEADER -->
				<div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
					<div class="flex min-w-0 items-start gap-3">
						<div
							class="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/30"
						>
							<UIcon
								name="i-lucide-message-circle"
								class="size-6 text-emerald-600 dark:text-emerald-400"
							/>
						</div>

						<div>
							<h3 class="text-base font-bold text-slate-900 dark:text-white">
								Scholarship Assistant
							</h3>

							<p class="text-sm text-slate-500 dark:text-slate-400">
								Have questions about scholarship applications? Ask below to get information from
								available scholarship records.
							</p>
						</div>
					</div>

					<UButton
						v-if="analytics.chatHistory.length"
						label="Clear Chat"
						icon="i-lucide-trash-2"
						color="neutral"
						variant="outline"
						size="sm"
						:disabled="analytics.isChatting"
						@click="clearConversation"
					/>
				</div>

				<!-- WELCOME MESSAGE -->
				<div
					v-if="!analytics.chatHistory.length"
					class="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-800/50"
				>
					<div class="flex items-start gap-3">
						<UIcon
							name="i-lucide-sparkles"
							class="mt-1 size-5 shrink-0 text-emerald-600"
						/>

						<div class="space-y-2">
							<p class="font-semibold text-slate-900 dark:text-white">
								Welcome to your Scholarship Assistant!
							</p>

							<p class="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
								I can help you check the number of pending applications, approved applications,
								registered students, and scholars. Choose a question below or type your own.
							</p>
						</div>
					</div>
				</div>

				<!-- SUGGESTED QUESTIONS -->
				<div class="space-y-2">
					<p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
						Suggested Questions
					</p>

					<div class="flex flex-wrap gap-2">
						<UButton
							v-for="suggestion in suggestedQuestions"
							:key="suggestion"
							:label="suggestion"
							color="neutral"
							variant="outline"
							size="sm"
							class="max-w-full whitespace-normal text-left"
							:disabled="analytics.isChatting"
							@click="sendQuestion(suggestion)"
						/>
					</div>
				</div>

				<!-- CONVERSATION -->
				<div
					v-if="analytics.chatHistory.length || analytics.isChatting"
					ref="conversationContainer"
					class="max-h-96 space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-950/40"
				>
					<div
						v-for="(message, index) in analytics.chatHistory"
						:key="index"
						class="flex"
						:class="message.role === 'user' ? 'justify-end' : 'justify-start'"
					>
						<div
							class="min-w-0 max-w-[90%] rounded-xl px-4 py-3 text-sm leading-relaxed sm:max-w-[80%]"
							:class="
								message.role === 'user'
									? 'bg-emerald-600 text-white'
									: 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
							"
						>
							<p class="mb-1 text-xs font-semibold opacity-75">
								{{ message.role === "user" ? "You" : "Scholarship Assistant" }}
							</p>

							<p class="whitespace-pre-wrap break-words">
								{{ message.content }}
							</p>
						</div>
					</div>

					<!-- ASSISTANT LOADING -->
					<div
						v-if="analytics.isChatting"
						class="flex items-center gap-2 text-sm text-slate-500"
					>
						<UIcon
							name="i-lucide-loader-circle"
							class="size-4 animate-spin"
						/>

						Checking scholarship records...
					</div>
				</div>

				<!-- CHAT ERROR -->
				<UAlert
					v-if="analytics.chatError"
					icon="i-lucide-message-circle-warning"
					title="We couldn't answer your question"
					:description="analytics.chatError"
					color="warning"
					variant="soft"
				/>

				<!-- QUESTION INPUT -->
				<div class="flex flex-col gap-3 sm:flex-row">
					<UInput
						v-model="question"
						icon="i-lucide-message-square"
						placeholder="Type your scholarship question here..."
						class="w-full min-w-0 flex-1"
						size="lg"
						:maxlength="1000"
						:disabled="analytics.isChatting"
						@keyup.enter="sendQuestion()"
					/>

					<UButton
						label="Ask Question"
						icon="i-lucide-send"
						color="success"
						size="lg"
						class="justify-center"
						:loading="analytics.isChatting"
						:disabled="!question.trim() || analytics.isChatting"
						@click="sendQuestion()"
					/>
				</div>

				<p class="text-xs text-slate-500 dark:text-slate-400">
					Responses are based on available scholarship records. Please verify important information
					before making decisions.
				</p>
			</div>
		</UCard>
	</div>
</template>
