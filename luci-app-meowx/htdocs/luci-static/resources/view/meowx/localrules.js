'use strict';
'require baseclass';
'require ui';
'require tools.meowx as meowx';
'require tools.localrules as localrules';

// 「本地规则」页（规格 miaomiaowuC/Design/local-rules.md §2 / §3，同客户端「本地规则」）：
//   列表：N 条 · 规则模式下生效、未同步条数、「同步到主控…」；每行规则、去向（不生效的标原因）、已同步 / 未同步；可编辑、删除、手动添加
//         （动作选「代理」时多一项「代理组」）。保存后正在跑的内核热重载（不重启、已有连接不断）。
//   同步：只上传、先预览再确认。预览显示写到哪里（当前订阅；管理员且订阅关联了模板时还有模板；只写模板时订阅那一行是「不写」）、
//         新增 / 更新 / 跳过几条、每条规则在主控那边落成什么；指定的组主控那份里没有时选「跳过 / 改走主代理组」（改了重新预览）。
//         请求由路由器交给 meowx-core panel local-rules（内核太旧、没登录、不是这台主控的订阅等原因用内核回的原文）。
// 「混入配置」里自由书写的规则表是另一回事：本地规则排在它前面。

function renderPage() {
    const state = {
        data: null,           // 路由器回的整份状态（localrules.state）
        view: 'list',         // list / sync
        editing: null,        // null = 没在编辑；{ original: 规则 | null, input, suffix, action, group, error, busy }
        busy: false,          // 正在删除 / 保存（重载内核要几秒）
        sync: null            // { phase: loading / ready / syncing / done / failed, reply, error, onMissing }
    };
    const root = E('div', { class: 'mx-lrpage' });

    const rules = () => state.data?.rules ?? [];

    const fail = (res) => ui.addNotification(null, E('p', {}, typeof res == 'string' ? res : localrules.errorText(res)), 'danger');

    const reload = () => localrules.state().then((res) => {
        if (res?.success === true) {
            state.data = res;
        } else if (state.data == null) {
            state.data = { failed: true };
        }
        draw();
    });

    // ---------- 列表 ----------

    const remove = (rule) => {
        if (state.busy) {
            return Promise.resolve();
        }
        state.busy = true;
        draw();
        return localrules.remove(rule.id).then((res) => {
            if (res?.success !== true) {
                return fail(res);
            }
            state.data = res;
            localrules.noteApply(res);
            localrules.askRemoveRemote(res);
        }, (err) => fail(String(err?.message ?? err))).finally(() => {
            state.busy = false;
            draw();
        });
    };

    const saveEditing = () => {
        const ed = state.editing;
        if (!ed || ed.busy) {
            return Promise.resolve();
        }
        if (ed.input.trim() == '') {
            return Promise.resolve();
        }
        ed.busy = true;
        ed.error = null;
        draw();
        return localrules.set(ed.input, ed.suffix ? 'suffix' : 'domain', ed.action, ed.action == 'proxy' ? ed.group : '', { replacing: ed.original?.id }).then((res) => {
            if (res?.success !== true) {
                ed.busy = false;
                ed.error = localrules.errorText(res);
                return;
            }
            state.data = res;
            state.editing = null;
            localrules.noteApply(res);
        }, (err) => {
            ed.busy = false;
            ed.error = String(err?.message ?? err);
        }).finally(draw);
    };

    // 输入像不像 IP（只用来换提示文字；到底按什么匹配由路由器规范化后定）
    const looksLikeIP = (input) => {
        const s = input.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/[\/?#].*$/, '').replace(/^.*@/, '');
        return /^\d{1,3}(\.\d{1,3}){3}(:\d*)?$/.test(s) || /^\[[0-9a-f:.]+\](:\d*)?$/i.test(s) || (/^[0-9a-f:.]+$/i.test(s) && (s.match(/:/g) ?? []).length >= 2);
    };

    const drawEditor = () => {
        const ed = state.editing;
        const groups = state.data?.groups ?? [];
        const main = state.data?.main_group;
        const isIP = looksLikeIP(ed.input);
        const matchRow = E('div', { class: 'mx-lr__field' });
        const drawMatch = () => {
            const ip = looksLikeIP(ed.input);
            matchRow.replaceChildren(
                E('div', { class: 'mx-lr__label' }, _('Match type')),
                ip ? E('div', { class: 'mx-lr__hint' }, _('The input is an IP, so it is matched as an IP'))
                    : localrules.segment([[true, localrules.matchTitle('suffix')], [false, localrules.matchTitle('domain')]], ed.suffix, (v) => {
                        ed.suffix = v;
                        drawMatch();
                    }, ed.busy),
                ip ? '' : E('div', { class: 'mx-lr__hint' }, ed.suffix
                    ? _('example.com and all of its subdomains (DOMAIN-SUFFIX)')
                    : _('Only this one domain (DOMAIN)'))
            );
        };
        let wasIP = isIP;
        const input = E('input', {
            type: 'text', class: 'mx-quickadd__input mx-lr__input', placeholder: _('Domain or IP, e.g. example.com'),
            autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', value: ed.input, disabled: ed.busy ? '' : null,
            input: (ev) => {
                ed.input = ev.target.value;
                const ip = looksLikeIP(ed.input);
                if (ip != wasIP) {
                    wasIP = ip;
                    drawMatch();
                }
            },
            keydown: (ev) => {
                if (ev.key == 'Enter') {
                    saveEditing();
                } else if (ev.key == 'Escape' && !ed.busy) {
                    state.editing = null;
                    draw();
                }
            }
        });
        drawMatch();
        const children = [
            E('div', { class: 'mx-subcard__label' }, ed.original ? _('Edit rule') : _('Add rule')),
            E('div', { class: 'mx-lr__field' }, [
                input,
                E('div', { class: 'mx-lr__hint' }, _('You can paste a URL directly: the scheme, path and port are removed. Wildcards and CIDR ranges are not supported.'))
            ]),
            matchRow,
            E('div', { class: 'mx-lr__field' }, [
                E('div', { class: 'mx-lr__label' }, _('Rule action')),
                localrules.segment(['direct', 'proxy', 'reject'].map((a) => [a, localrules.actionTitle(a)]), ed.action, (v) => {
                    ed.action = v;
                    draw();
                }, ed.busy)
            ])
        ];
        if (ed.action == 'proxy') {
            const select = E('select', {
                class: 'cbi-input-select mx-lr__select', disabled: ed.busy ? '' : null,
                change: (ev) => {
                    ed.group = ev.target.value;
                }
            }, [
                E('option', { value: '' }, _('Follow the main proxy group (%s)').format(main ?? '—')),
                ...groups.map((g) => E('option', { value: g }, g)),
                // 这条规则原来指定的组已经不在当前订阅里：照样列出来，免得一打开就被悄悄改掉
                ed.group && !groups.includes(ed.group) ? E('option', { value: ed.group }, _('%s (not in the current subscription)').format(ed.group)) : ''
            ]);
            select.value = ed.group;
            children.push(E('div', { class: 'mx-lr__field' }, [
                E('div', { class: 'mx-lr__label' }, _('Proxy group')),
                select,
                E('div', { class: 'mx-lr__hint' }, _('Follow the main proxy group: the group the subscription\'s catch-all rule points to; it follows along when you change subscriptions. A rule whose group is not in the current subscription is inactive for now.'))
            ]));
        }
        if (ed.error) {
            children.push(E('div', { class: 'mx-account__error' }, ed.error));
        }
        children.push(E('div', { class: 'mx-lr__buttons' }, [
            E('button', {
                type: 'button', class: 'cbi-button cbi-button-action' + (ed.busy ? ' spinning' : ''), disabled: ed.busy ? '' : null,
                click: saveEditing
            }, _('Save')),
            E('button', {
                type: 'button', class: 'cbi-button', disabled: ed.busy ? '' : null,
                click: () => {
                    state.editing = null;
                    draw();
                }
            }, _('Cancel')),
            ed.busy ? E('span', { class: 'mx-lr__hint' }, _('Saving and applying…')) : ''
        ]));
        const card = E('div', { class: 'mx-account mx-lr__editor' }, children);
        if (!ed.focused) {
            ed.focused = true;
            requestAnimationFrame(() => input.focus());
        }
        return card;
    };

    const edit = (rule) => {
        state.editing = rule
            ? { original: rule, input: rule.value, suffix: rule.match != 'domain', action: rule.action, group: rule.group ?? '' }
            : { original: null, input: '', suffix: true, action: 'direct', group: '' };
        draw();
    };

    const drawSummary = () => {
        const d = state.data;
        const n = rules().length;
        const s = d.sync ?? {};
        // 不能同步（没登录、在用的不是这台主控的订阅…）：按钮灰掉、写原因，不写「N 条未同步」
        const pending = s.available ? (+s.unsynced || 0) : 0;
        let sub;
        if (!s.available) {
            sub = localrules.syncReason(s.reason) ?? _('No subscription is in use');
        } else if (pending == 0) {
            sub = _('All synced to "%s"').format(s.name || '—');
        } else {
            sub = _('%d not synced · written to "%s"').format(pending, s.name || '—');
        }
        const other = d.core_only ? _('"Core Only" is on: mixin does not take effect, so local rules do not apply either.')
            : (d.mode && d.mode != 'rule'
                ? _('The outbound mode is %s, so local rules do not apply (they only work in rule mode).').format(localrules.modeTitle(d.mode))
                : null);
        return E('div', { class: 'mx-account mx-lr__summary' }, [
            E('div', { class: 'mx-nodes__head' }, [
                E('div', {}, [
                    E('div', { class: 'mx-subcard__label' }, _('Local Rules')),
                    E('div', { class: 'mx-nodes__count' }, _('%d rules · effective in rule mode').format(n)),
                    E('div', { class: 'mx-lr__syncsub' + (pending > 0 ? ' is-pending' : '') }, sub)
                ]),
                E('div', { class: 'mx-nodes__actions' }, [
                    E('button', {
                        type: 'button', class: 'cbi-button cbi-button-action',
                        disabled: !s.available || n == 0 || state.busy || state.editing?.busy ? '' : null,
                        click: openSync
                    }, _('Sync to the panel…'))
                ])
            ]),
            other ? E('div', { class: 'mx-po0__note mx-lr__warn' }, other) : '',
            E('div', { class: 'mx-po0__note' }, _('Upload only: the rules on this router are written into the current subscription (and into the template too when you are an admin and the subscription has one), merged by domain; rules uploaded from other devices are kept. You preview first and nothing is written until you confirm.'))
        ]);
    };

    const drawRow = (rule) => {
        const shown = localrules.display(rule);
        const locked = state.busy || !!state.editing?.busy;
        return E('div', { class: 'mx-po0__row mx-lr__row' }, [
            E('div', { class: 'mx-po0__main' }, [
                E('div', { class: 'mx-po0__addr', title: rule.text }, rule.value),
                E('div', { class: 'mx-po0__token' }, [
                    E('span', {}, rule.text.replace(/,.*$/, '') + ' · ' + localrules.matchTitle(rule.match)),
                    rule.synced == null ? '' : E('span', { class: 'mx-lr__sync' + (rule.synced ? ' is-synced' : '') }, rule.synced ? _('Synced') : _('Not synced'))
                ]),
                shown.reason ? E('div', { class: 'mx-lr__reason' }, shown.reason) : ''
            ]),
            E('span', { class: 'mx-lr__chip is-' + (shown.reason ? 'off' : rule.action), title: shown.text }, shown.text),
            E('button', { type: 'button', class: 'cbi-button', disabled: locked ? '' : null, click: () => edit(rule) }, _('Edit')),
            E('button', { type: 'button', class: 'cbi-button cbi-button-negative', disabled: locked ? '' : null, click: () => remove(rule) }, _('Delete'))
        ]);
    };

    const drawList = () => {
        const n = rules().length;
        const children = [
            E('div', { class: 'mx-nodes__head' }, [
                E('div', { class: 'mx-subcard__label' }, _('Added (%d)').format(n)),
                E('div', { class: 'mx-nodes__actions' }, [
                    state.busy ? E('span', { class: 'mx-lr__hint' }, [E('span', { class: 'spinning' }, _('Saving and applying…'))]) : '',
                    E('button', {
                        type: 'button', class: 'cbi-button cbi-button-add', disabled: state.editing || state.busy ? '' : null,
                        click: () => edit(null)
                    }, _('Add rule'))
                ])
            ])
        ];
        children.push(n == 0
            ? E('div', { class: 'mx-po0__empty mx-lr__empty' }, _('None added yet'))
            : E('div', { class: 'mx-po0__list mx-lr__list' }, rules().map(drawRow)));
        children.push(E('div', { class: 'mx-po0__note' }, _('Only works in rule mode, ahead of the subscription rules and the rules under Mixin Config; matched from top to bottom, newest first. "Proxy" can follow the subscription\'s main proxy group or use a group you pick; a rule whose group is not in the current subscription is inactive for now. Takes effect as soon as it is saved; connections that are already open are not affected. You can also set a rule straight from a connection on the Connections tab.')));
        return E('div', { class: 'mx-account mx-lr__listcard' }, children);
    };

    // ---------- 同步到主控 ----------

    const canWrite = (r) => r?.subscription?.ok === true || (r?.template_only === true && r?.template?.write === true);
    const counts = (r) => r?.counts ?? {};
    const changes = (r) => (+counts(r).add || 0) + (+counts(r).update || 0) + (+counts(r).remove || 0);

    const runPreview = () => {
        const s = state.sync;
        const ticket = s.ticket = (s.ticket ?? 0) + 1;
        s.phase = 'loading';
        draw();
        return localrules.preview(s.onMissing).then((res) => {
            if (state.sync !== s || s.ticket != ticket) {
                return;   // 离开了同步页，或又发了一次预览
            }
            if (res?.success === true) {
                s.phase = 'ready';
                s.reply = res;
            } else {
                s.phase = 'failed';
                s.error = localrules.syncErrorText(res);
            }
            draw();
        }, (err) => {
            if (state.sync === s && s.ticket == ticket) {
                s.phase = 'failed';
                s.error = String(err?.message ?? err);
                draw();
            }
        });
    };

    const runSync = () => {
        const s = state.sync;
        if (s.phase != 'ready') {
            return Promise.resolve();
        }
        s.phase = 'syncing';
        draw();
        return localrules.sync(s.onMissing).then((res) => {
            if (res?.success === true) {
                s.phase = 'done';
                s.reply = res;
            } else {
                s.phase = 'failed';
                s.error = localrules.syncErrorText(res);
            }
            // 就算已经离开同步页，写进去的也记下了：列表的同步状态重取
            return reload();
        }, (err) => {
            s.phase = 'failed';
            s.error = String(err?.message ?? err);
            draw();
        });
    };

    const openSync = () => {
        state.editing = null;
        state.view = 'sync';
        state.sync = { phase: 'loading', reply: null, error: null, onMissing: 'skip' };
        runPreview();
    };

    const closeSync = () => {
        state.view = 'list';
        state.sync = null;
        return reload();
    };

    // 「写到哪里」的一行：ok = 会写（绿勾）；muted = 这一处不写、但不是出错（只写模板时的订阅那一行，灰色减号）；否则红叉
    const destination = (ok, muted, title, reason) => E('div', { class: 'mx-lr__dest-row' }, [
        E('span', { class: 'mx-lr__mark is-' + (ok ? 'ok' : muted ? 'muted' : 'bad'), 'aria-hidden': 'true' }, ok ? '✓' : muted ? '–' : '✕'),
        E('div', {}, [
            E('div', { class: 'mx-lr__dest-title' }, title),
            reason ? E('div', { class: 'mx-lr__dest-reason' + (ok || muted ? '' : ' is-bad') }, reason) : ''
        ])
    ]);

    const templateNote = (r) => {
        if (r.template_only) {
            return _('The rules are written into this template only: every subscription that uses it carries them');
        }
        // 整句各一条译文（LuCI 查译文前会去掉首尾空白，拼接的片段翻不上）
        if (+r.template?.skipped > 0) {
            return _('You are an admin and this subscription is linked to this template: every subscription that uses it carries these rules (%d rules use a group the template does not have and are not written into the template)').format(+r.template.skipped);
        }
        return _('You are an admin and this subscription is linked to this template: every subscription that uses it carries these rules');
    };

    const confirmTitle = (r) => {
        if (!canWrite(r)) {
            return _('Cannot sync');
        }
        if (changes(r) == 0) {
            return _('No changes to sync');
        }
        return _('Sync %d rules to the panel').format((+counts(r).add || 0) + (+counts(r).update || 0));
    };

    const doneSummary = (r) => {
        const c = counts(r);
        const parts = [_('Added %d').format(+c.add || 0), _('Updated %d').format(+c.update || 0)];
        if (+c.remove > 0) {
            parts.push(_('Removed %d').format(+c.remove));
        }
        if (+c.skip > 0) {
            parts.push(_('Skipped %d').format(+c.skip));
        }
        if (r.template_only) {
            parts.push(_('written into template %s').format(r.template?.filename ?? ''));
        } else if (r.template?.write) {
            parts.push(_('also written into template %s').format(r.template?.filename ?? ''));
        }
        return parts.join(' · ');
    };

    // 一条规则在主控那边的结果：规则行，或者为什么跳过
    const outcome = (item) => {
        if (item.status == 'ok') {
            return { text: item.line || item.target || '', ok: true };
        }
        if (item.status == 'missing_group') {
            return { text: _('The panel\'s copy has no "%s"; skipped').format(item.group ?? ''), ok: false };
        }
        return { text: item.reason ? _('Skipped: %s').format(item.reason) : _('The panel does not accept this rule; skipped'), ok: false };
    };

    const section = (title, body, footer) => E('div', { class: 'mx-lr__section' }, [
        E('div', { class: 'mx-po0__group' }, title),
        ...[].concat(body),
        footer ? E('div', { class: 'mx-po0__note' }, footer) : ''
    ]);

    const drawSync = () => {
        const s = state.sync;
        const head = (right) => E('div', { class: 'mx-nodes__head' }, [
            E('div', { class: 'mx-nodes__count' }, _('Sync to the panel')),
            E('div', { class: 'mx-nodes__actions' }, [].concat(right))
        ]);
        const cancel = E('button', { type: 'button', class: 'cbi-button', disabled: s.phase == 'syncing' ? '' : null, click: closeSync }, _('Cancel'));
        if (s.phase == 'loading') {
            return E('div', { class: 'mx-account mx-lr__synccard' }, [
                head(cancel),
                E('div', { class: 'mx-po0__empty mx-lr__empty' }, [E('span', { class: 'spinning' }, _('Asking the panel for a preview…'))])
            ]);
        }
        if (s.phase == 'failed') {
            return E('div', { class: 'mx-account mx-lr__synccard' }, [
                head(cancel),
                E('div', { class: 'mx-account__error' }, s.error),
                E('div', { class: 'mx-lr__buttons' }, [
                    E('button', { type: 'button', class: 'cbi-button cbi-button-action', click: runPreview }, _('Retry'))
                ])
            ]);
        }
        const r = s.reply;
        if (s.phase == 'done') {
            return E('div', { class: 'mx-account mx-lr__synccard' }, [
                head(E('button', { type: 'button', class: 'cbi-button cbi-button-action', click: closeSync }, _('Done'))),
                E('div', { class: 'mx-lr__dest-row mx-lr__done' }, [
                    E('span', { class: 'mx-lr__mark is-ok', 'aria-hidden': 'true' }, '✓'),
                    E('div', {}, [
                        E('div', { class: 'mx-lr__dest-title' }, _('Synced to the panel')),
                        E('div', { class: 'mx-lr__dest-reason' }, doneSummary(r))
                    ])
                ]),
                E('div', { class: 'mx-po0__note' }, _('The panel updates the subscription; online clients switch to the new config shortly.'))
            ]);
        }
        const syncing = s.phase == 'syncing';
        const byId = {};
        for (const rule of rules()) {
            byId[rule.id] = rule;
        }
        const items = Array.isArray(r.rules) ? r.rules : [];
        const missing = items.filter((x) => x.status == 'missing_group').length;
        const c = counts(r);
        const children = [head(cancel)];

        const where = [destination(r.subscription?.ok === true, canWrite(r),
            _('Current subscription "%s"').format(r.subscription?.name || state.data?.sync?.name || ''), r.subscription?.reason)];
        if (r.template?.write) {
            where.push(destination(true, false, _('Template %s').format(r.template.filename ?? ''), templateNote(r)));
        } else if (r.template?.reason) {
            where.push(destination(false, false, _('Panel template'), r.template.reason));
        }
        children.push(section(_('Where it is written'), where));

        const stat = (label, value) => E('div', { class: 'mx-lr__stat' }, [E('span', {}, label), E('span', { class: 'mx-lr__statnum' }, String(+value || 0))]);
        children.push(section(_('This sync'), E('div', { class: 'mx-lr__stats' }, [
            stat(_('Rules to add'), c.add), stat(_('Route updated'), c.update), stat(_('Already the same'), c.unchanged),
            +c.skip > 0 ? stat(_('Rules skipped'), c.skip) : ''
        ]), _('After syncing, the panel has %d rules in this set (rules uploaded from other devices are kept).').format(+c.remote_total || 0)));

        if (missing > 0 || s.onMissing == 'main') {
            const radio = (value, title) => E('label', { class: 'mx-lr__radio' }, [
                E('input', {
                    type: 'radio', name: 'mx-lr-missing', checked: s.onMissing == value ? '' : null, disabled: syncing ? '' : null,
                    change: () => {
                        if (s.onMissing != value) {
                            s.onMissing = value;
                            runPreview();
                        }
                    }
                }),
                E('span', {}, title)
            ]);
            children.push(section(_('Groups the panel\'s copy does not have'), [
                radio('skip', _('Skip these rules')),
                radio('main', _('Use the main proxy group instead (%s)').format(r.main_group || '—'))
            ], _('The panel does not create proxy groups for you.')));
        }

        children.push(section(_('Rules (%d)').format(items.length), E('div', { class: 'mx-po0__list mx-lr__list' }, items.map((item) => {
            const result = outcome(item);
            const local = byId[`${item.match}:${item.value}`];
            return E('div', { class: 'mx-po0__row' }, [
                E('div', { class: 'mx-po0__main' }, [
                    E('div', { class: 'mx-po0__addr' }, local?.value ?? item.value ?? ''),
                    E('div', { class: result.ok ? 'mx-po0__token' : 'mx-lr__reason' }, result.text)
                ])
            ]);
        }))));

        children.push(E('div', { class: 'mx-lr__buttons' }, [
            E('button', {
                type: 'button', class: 'cbi-button cbi-button-action' + (syncing ? ' spinning' : ''),
                disabled: syncing || !(canWrite(r) && changes(r) > 0) ? '' : null,
                click: runSync
            }, confirmTitle(r))
        ]));
        children.push(E('div', { class: 'mx-po0__note' }, _('After writing, the panel updates the subscription and online clients (this router included) switch to the new config shortly. The rules on this router are kept.')));
        return E('div', { class: 'mx-account mx-lr__synccard' }, children);
    };

    // ---------- 画 ----------

    const draw = () => {
        if (state.data == null) {
            root.replaceChildren(E('div', { class: 'mx-account' }, E('div', { class: 'mx-po0__empty' }, [E('span', { class: 'spinning' }, _('Loading…'))])));
            return;
        }
        if (state.data.failed) {
            root.replaceChildren(E('div', { class: 'mx-account' }, [
                E('div', { class: 'mx-po0__empty' }, _('Could not load local rules. Make sure the MeowX packages are all updated to the same version, then try again.')),
                E('div', { class: 'mx-lr__buttons' }, [E('button', { type: 'button', class: 'cbi-button', click: () => { state.data = null; draw(); reload(); } }, _('Retry'))])
            ]));
            return;
        }
        if (state.view == 'sync' && state.sync) {
            root.replaceChildren(drawSync());
            return;
        }
        const children = [drawSummary()];
        if (state.editing) {
            children.push(drawEditor());
        }
        children.push(drawList());
        root.replaceChildren(...children);
    };

    root.start = () => {
        // 正在编辑 / 保存 / 同步时不重取（别把填了一半的表单、预览结果换掉）
        if (state.editing || state.busy || state.view == 'sync') {
            return Promise.resolve();
        }
        return reload();
    };

    draw();
    return root;
}

return baseclass.extend({
    load: function () {
        return Promise.resolve();
    },
    render: function () {
        this.page = renderPage();
        const map = E('div', { id: 'cbi-meowx', class: 'cbi-map' });
        this.page.start();
        return meowx.decorate(map, { hero: [E('div', { class: 'mx-cards' }, [this.page])] });
    },
    // 切回来时重取：连接页签里可能加了规则，别的页签里可能换了订阅 / 出站模式
    onShow: function () {
        return this.page?.start();
    }
});
