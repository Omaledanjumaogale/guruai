<script lang="ts">
	import PageHeader from "$lib/components/PageHeader.svelte";
	import BrandBanner from "$lib/components/BrandBanner.svelte";
	import MarkdownLite from "$lib/components/MarkdownLite.svelte";
	import StatusDot from "$lib/components/StatusDot.svelte";
	import { workspaceId, toastOk, toastErr, errorText } from "$lib/stores";
	import { gq, mx, ax } from "$lib/convex";
	import { route, detectTask, agentPick, DEFAULT_MODELS, TASK_TYPES, type ModelHealth } from "$lib/routing";
	import CopyButton from "$lib/components/CopyButton.svelte";
	import Logo from "$lib/components/Logo.svelte";

	const wid = $derived($workspaceId);

	// ---- chat list ----
	const S_chats = $derived(wid ? gq("chats.list", { workspaceId: wid }) : null);
	const chats = $derived(S_chats ? $S_chats : null);
	let activeChat = $state<string>("");
	const currentChat = $derived((chats ?? []).find((c: any) => c._id === activeChat) ?? null);
	const S_messages = $derived(currentChat ? gq("chats.messagesFor", { chatId: currentChat._id }) : null);
	const messages = $derived(S_messages ? ($S_messages ?? []) : []);

	// ---- composer state ----
	let draft = $state("");
	let sending = $state(false);
	type PickerMode = "agent" | "auto" | "manual";
	let pickerMode = $state<PickerMode>("agent");
	const autoRoute = $derived(pickerMode !== "manual");
	let manualProvider = $state("openai");
	let manualModel = $state(DEFAULT_MODELS.openai[0].model);

	const S_connectors = $derived(wid ? gq("connectors.list", { workspaceId: wid }) : null);
	const connectors = $derived(S_connectors ? $S_connectors : null);
	const S_routingRules = $derived(wid ? gq("settings.readSetting", { workspaceId: wid, key: "routing.rules" }) : null);
	const routingRules = $derived(S_routingRules ? $S_routingRules : null);
	const S_health = $derived(wid ? gq<ModelHealth[]>("usage.modelHealth", { workspaceId: wid }) : null);
	const health = $derived(S_health ? ($S_health ?? []) : []);

	async function newChat(title = "New chat") {
		const id = (await mx("chats.create", { workspaceId: wid, title, model: "auto", provider: "auto", routedBy: "gururoute" })) as unknown as string;
		activeChat = id;
		return id;
	}

	async function send() {
		const text = draft.trim();
		if (!text || sending) return;
		sending = true;
		draft = "";
		try {
			const chatId = currentChat?._id || activeChat || (await newChat(text.slice(0, 70))) || "";
			if (!chatId) throw new Error("Could not open a chat. Check your connection and try again.");
			activeChat = chatId;
			await mx("chats.addMessage", { chatId, workspaceId: wid, role: "user", content: text });
			// Route the task.
			const task = detectTask(text);
			const available = (connectors ?? []).map((c: any) => ({ provider: c.provider }));
			const result =
				pickerMode === "agent"
					? agentPick(task, available, routingRules ?? [], health)
					: pickerMode === "auto"
						? route(task, available, routingRules ?? [])
						: { provider: manualProvider, model: manualModel, reason: "Manual selection", ranked: [] };
			const history = [...(messages ?? []), { role: "user", content: text }].slice(-12).map((m: any) => ({ role: m.role, content: m.content }));
			const out = await ax("ai.chat", { workspaceId: wid, messages: history, provider: result.provider, model: result.model });
			await mx("chats.appendAssistant", { chatId, workspaceId: wid, content: out.text, model: `${result.provider}:${result.model}`, tokens: out.tokens });
			if (pickerMode === "agent") toastOk(result.reason.slice(0, 120));
			else if (pickerMode === "auto") toastOk(`GuruRoute → ${result.provider} (${task})`);
		} catch (e) {
			toastErr(e);
			const errText = errorText(e);
			if (activeChat) {
				await mx("chats.addMessage", { chatId: activeChat, workspaceId: wid, role: "system", content: `⚠️ ${errText}` }).catch(() => {});
			}
		} finally {
			sending = false;
		}
	}

	async function act(fn: "pin" | "archive" | "delete") {
		if (!currentChat) return;
		if (fn === "delete") {
			await mx("chats.remove", { id: currentChat._id });
			activeChat = "";
		} else if (fn === "pin") {
			await mx("chats.setPinned", { id: currentChat._id, pinned: !currentChat.pinned });
		} else {
			await mx("chats.setArchived", { id: currentChat._id, archived: true });
			activeChat = "";
		}
	}
</script>

{#snippet codeaction(code: string)}<CopyButton text={code} />{/snippet}

<PageHeader title="💬 Chat" blurb="Multi-model AI chat. Leave the engine on Auto and GuruRoute sends each message to the best connector for the job.">
	<button class="guru-btn guru-btn-primary" onclick={() => newChat()}>＋ New chat</button>
</PageHeader>

<BrandBanner name="chat" />

<div class="grid gap-4 lg:grid-cols-[260px_1fr]">
	<!-- chat list -->
	<aside class="guru-card max-h-[70vh] overflow-y-auto p-3">
		<div class="mb-2 flex items-center justify-between px-1">
			<h2 class="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--muted)]">History</h2>
			{#if currentChat}
				<div class="flex gap-1">
					<button class="rounded p-1 text-xs text-[var(--muted)] transition hover:text-[var(--ink)]" title="Pin" onclick={() => act("pin")}>{currentChat.pinned ? "★" : "☆"}</button>
					<button class="rounded p-1 text-xs text-[var(--muted)] transition hover:text-[var(--ink)]" title="Archive" onclick={() => act("archive")}>🗄</button>
					<button class="rounded p-1 text-xs text-[var(--muted)] transition hover:text-[var(--accent)]" title="Delete" onclick={() => act("delete")}>🗑</button>
				</div>
			{/if}
		</div>
		{#if chats?.length}
			<ul class="space-y-1">
				{#each chats as c (c._id)}
					<li>
						<button class="w-full rounded-lg px-3 py-2 text-left text-sm transition {activeChat === c._id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--ink-soft)] hover:bg-[var(--surface-2)]'}" onclick={() => (activeChat = c._id)}>
							<span class="line-clamp-1">{c.pinned ? "★ " : ""}{c.title}</span>
							<span class="text-[10px] text-[var(--muted)]">{c.provider}:{c.model}</span>
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="px-1 py-4 text-[12.5px] leading-relaxed text-[var(--muted)]">No chats yet. Start one — history is saved to your workspace.</p>
		{/if}
	</aside>

	<!-- conversation -->
	<section class="guru-card flex min-h-[60vh] flex-col p-0">
		<div class="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-2.5">
			<div class="flex items-center gap-2">
				<select class="guru-input !w-auto !py-1 text-xs" bind:value={pickerMode} aria-label="Model selector">
					<option value="agent">🤖 AI Agent — picks & switches models by capacity & performance</option>
					<option value="auto">⚡ GuruRoute Auto — best task fit</option>
					<option value="manual">🎯 Choose a model myself</option>
				</select>
				{#if pickerMode === "manual"}
					<select class="guru-input !w-auto !py-1 text-xs" bind:value={manualProvider}>
						{#each Object.keys(DEFAULT_MODELS) as p (p)}
							<option value={p}>{p}</option>
						{/each}
					</select>
					<select class="guru-input !w-auto !py-1 text-xs" bind:value={manualModel}>
						{#each DEFAULT_MODELS[manualProvider] ?? [] as m (m.model)}
							<option value={m.model}>{m.label}</option>
						{/each}
					</select>
				{/if}
			</div>
			<span class="text-[10px] text-[var(--muted)]">{connectors ? `${connectors.length} connector(s) ready` : ""}</span>
		</div>

		<div class="flex-1 space-y-3 overflow-y-auto p-4">
			{#if messages.length === 0}
				<div class="flex h-full flex-col items-center justify-center gap-2 text-center">
					<div class="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--line)] bg-[var(--surface-2)]"><Logo size={38} wordmark={false} /></div>
					<p class="mt-1 text-lg font-extrabold tracking-tight text-[var(--ink)]">Ask Guru anything</p>
					<p class="max-w-sm text-[12.5px] leading-relaxed text-[var(--muted)]">Chat, code, analyse, plan — GuruRoute picks the strongest model you have connected for every message.</p>
				</div>
			{:else}
				{#each messages as m (m._id)}
					<div class="flex {m.role === 'user' ? 'justify-end' : 'justify-start'}">
						<div class="max-w-[85%] rounded-2xl px-4 py-2.5 {m.role === 'user' ? 'bg-[var(--accent)] text-white' : 'border border-[var(--line)] bg-[var(--surface-2)]'}">
							{#if m.role === "system"}
								<p class="text-xs text-amber-200">{m.content}</p>
							{:else if m.role === "user"}
								<p class="whitespace-pre-wrap text-[14px] leading-relaxed text-white">{m.content}</p>
							{:else}
								<MarkdownLite content={m.content} codeaction={codeaction} />
								<div class="mt-1 flex items-center justify-end gap-2">
									<span class="text-[10px] text-[var(--muted)]">{m.model ?? ""}</span>
								</div>
							{/if}
						</div>
					</div>
				{/each}
				{#if sending}
					<div class="flex items-center gap-2 text-sm text-[var(--muted)]"><span class="guru-spin h-4 w-4 rounded-full border-2 border-[var(--line-strong)] border-t-[var(--accent)]"></span> Guru is thinking…</div>
				{/if}
			{/if}
		</div>

		<form class="flex items-end gap-2 border-t border-[var(--line)] p-3" onsubmit={(e) => { e.preventDefault(); send(); }}>
			<textarea
				class="guru-input max-h-40 min-h-[44px] flex-1 resize-y"
				placeholder="Message Guru…  (Enter to send, Shift+Enter for a new line)"
				bind:value={draft}
				onkeydown={(e) => {
					if (e.key === "Enter" && !e.shiftKey) {
						e.preventDefault();
						send();
					}
				}}
			></textarea>
			<button class="guru-btn guru-btn-primary" type="submit" disabled={sending || !draft.trim()}>Send</button>
		</form>
	</section>
</div>