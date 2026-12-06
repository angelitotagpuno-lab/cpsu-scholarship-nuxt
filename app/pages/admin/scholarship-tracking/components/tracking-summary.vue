<script setup lang="ts">
import { computed } from "vue";
import type { TrackingSummary } from "~/types/scholarship-tracking";

const props = defineProps<{
	summary: TrackingSummary;
	loading?: boolean;
}>();

const cards = computed(() => [
	{
		label: "Total Batches",
		value: props.summary.total,
		icon: "i-lucide-layers",
		color: "text-slate-500",
	},
	{
		label: "Billed",
		value: props.summary.billed,
		icon: "i-lucide-file-check",
		color: "text-blue-500",
	},
	{
		label: "Payrolled",
		value: props.summary.payrolled,
		icon: "i-lucide-wallet",
		color: "text-purple-500",
	},
	{
		label: "Released",
		value: props.summary.released,
		icon: "i-lucide-banknote",
		color: "text-green-500",
	},
	{
		label: "Liquidated",
		value: props.summary.liquidated,
		icon: "i-lucide-clipboard-check",
		color: "text-teal-500",
	},
	{
		label: "PR Arrived",
		value: props.summary.prArrived,
		icon: "i-lucide-package-check",
		color: "text-amber-500",
	},
]);

const formattedCost = computed(() =>
	new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
	}).format(Number(props.summary.administrativeCost)),
);
</script>

<template>
	<div class="space-y-4">
		<div class="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
			<UCard
				v-for="card in cards"
				:key="card.label"
			>
				<div class="flex items-start justify-between gap-2">
					<div class="space-y-2">
						<p class="text-sm text-muted">
							{{ card.label }}
						</p>

						<USkeleton
							v-if="loading"
							class="h-8 w-16"
						/>

						<p
							v-else
							class="text-2xl font-bold"
						>
							{{ card.value }}
						</p>
					</div>

					<UIcon
						:name="card.icon"
						:class="card.color"
						class="size-6 shrink-0"
					/>
				</div>
			</UCard>
		</div>

		<UCard>
			<div class="flex items-center justify-between">
				<div>
					<p class="text-sm text-muted">Total Administrative Cost</p>

					<USkeleton
						v-if="loading"
						class="mt-2 h-8 w-40"
					/>

					<p
						v-else
						class="mt-1 text-2xl font-bold"
					>
						{{ formattedCost }}
					</p>
				</div>

				<UIcon
					name="i-lucide-banknote"
					class="size-9 text-green-500"
				/>
			</div>
		</UCard>
	</div>
</template>
