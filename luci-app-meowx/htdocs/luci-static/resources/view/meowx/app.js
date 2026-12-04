'use strict';
'require form';
'require baseclass';
'require uci';
'require poll';
'require ui';
'require tools.meowx as meowx';

// 首页主卡：与客户端的连接主卡同一套样子（运行中樱粉底 + 状态点涟漪，未运行中性底）
function renderHero(appVersion, coreVersion, running, lastError) {
    // 浅 / 深两张 Logo 都放上，由 CSS 按深浅色显示一张
    const logo = E('span', { class: 'mx-hero__logo' }, [
        E('img', { class: 'mx-logo-light', alt: '', src: L.resource('view/meowx/logo-light.png') }),
        E('img', { class: 'mx-logo-dark', alt: '', src: L.resource('view/meowx/logo-dark.png') })
    ]);
    const meta = [];
    if (coreVersion) {
        meta.push(`${_('Core Version')} ${coreVersion}`);
    }
    if (appVersion) {
        meta.push(`${_('App Version')} ${appVersion}`);
    }
    const action = function (title, handler, primary) {
        return E('button', {
            type: 'button',
            class: 'cbi-button' + (primary ? ' mx-primary' : ''),
            click: function (ev) {
                return meowx.busy(ev.currentTarget, handler);
            }
        }, title);
    };
    const hero = E('div', { class: 'mx-hero' }, [
        logo,
        E('div', { class: 'mx-hero__main' }, [
            E('div', { class: 'mx-hero__title' }, 'MeowX'),
            E('div', { class: 'mx-status' }, [E('span', { class: 'mx-status__dot' }), E('span', { class: 'mx-status__text' })]),
            E('div', { class: 'mx-hero__meta' }, meta.join(' · ')),
            E('div', { class: 'mx-hero__hint', hidden: '' }, _('Core only: the core runs, but router and LAN traffic is not taken over. Turn off "Core Only" below and save to start the transparent proxy.')),
            E('div', { class: 'mx-hero__error', hidden: '' })
        ]),
        E('div', { class: 'mx-hero__actions' }, [
            action(_('Reload Service'), function () { return meowx.reload(); }, true),
            action(_('Restart Service'), function () { return meowx.restart(); }),
            action(_('Open Dashboard'), function () {
                return meowx.openDashboard().catch(function (err) {
                    // 面板下载失败（内核拉不到 GitHub 等）
                    if (err?.message && err.message != 'no-controller') {
                        ui.addNotification(null, E('p', _('Failed to download the web dashboard: %s').format(err.message == 'download-failed' ? _('no response from the core') : err.message)), 'warning');
                        return;
                    }
                    return meowx.status().then(function (running) {
                        ui.addNotification(null, E('p', running ? _('The running config has no external controller, so the web dashboard is unavailable. Fill in the API listen address under Mixin Config → External Control Config, then reload the service.') : _('The core is not running. Choose a subscription and start the service first.')), 'warning');
                    });
                });
            }),
            // 更新的是内核自带的 Web 面板（不是插件本身，插件在「关于」里更新）：走内核的 API，内核没在跑时没法更新，给个提示而不是没反应
            action(_('Update Dashboard'), function () {
                return meowx.status().then(function (running) {
                    if (!running) {
                        ui.addNotification(null, E('p', _('The core is not running, so the web dashboard cannot be updated. Start the service first.')), 'warning');
                        return;
                    }
                    return meowx.updateDashboard().then(function (res) {
                        if (res?.status == 'ok') {
                            ui.addNotification(null, E('p', _('Web dashboard updated')), 'info');
                        } else if (res?.message) {
                            ui.addNotification(null, E('p', _('Failed to update the web dashboard: %s').format(res.message)), 'warning');
                        } else {
                            // 回包是空的：运行的配置里没有外部控制端口（混入配置里的 API 监听地址被清空了），内核的 API 根本没开
                            ui.addNotification(null, E('p', _('The running config has no external controller, so the web dashboard is unavailable. Fill in the API listen address under Mixin Config → External Control Config, then reload the service.')), 'warning');
                        }
                    });
                });
            })
        ])
    ]);
    return updateHero(hero, running, lastError);
}

// 账户下还没导入的订阅：名称 + 用量 / 到期 + 「导入」
function renderAccountSubscriptions(subscriptions, reload) {
    const box = E('div', { class: 'mx-acctsubs' }, E('div', { class: 'mx-acctsubs__hint' }, _('Account subscriptions…')));
    meowx.panelSubscriptions().then(function (res) {
        const pending = meowx.notDownloaded(res?.subscriptions ?? [], subscriptions.map((s) => s.url));
        if (pending.length == 0) {
            box.remove();
            return;
        }
        box.replaceChildren(E('div', { class: 'mx-acctsubs__hint' }, _('Subscriptions in your panel account')), ...pending.map(function (sub) {
            const meta = [];
            const used = +sub.traffic_used, total = +sub.traffic_total;
            if (total > 0) {
                meta.push(`${meowx.formatBytes(used || 0)} / ${meowx.formatBytes(total)}`);
            }
            const expire = sub.expire_at ? Date.parse(sub.expire_at) : NaN;
            if (isFinite(expire)) {
                const days = Math.floor((expire - Date.now()) / 86400000);
                meta.push(days < 0 ? _('Expired') : _('Expires in %d days').format(days));
            }
            return E('div', { class: 'mx-acctsubs__row' }, [
                E('div', { class: 'mx-acctsubs__main' }, [
                    E('div', { class: 'mx-acctsubs__name' }, sub.name),
                    meta.length ? E('div', { class: 'mx-acctsubs__meta' }, meta.join(' · ')) : ''
                ]),
                E('button', {
                    type: 'button',
                    class: 'cbi-button cbi-button-action',
                    click: function (ev) {
                        return meowx.busy(ev.currentTarget, function () {
                            return meowx.addSubscription(sub.url, sub.name).then(function (r) {
                                if (!r?.success) {
                                    ui.addNotification(null, E('p', _('Subscription added, but the update failed: %s. Check the link and update it again.').format(meowx.subscriptionError(r))), 'warning');
                                }
                                return r?.section_id ? meowx.switchProfile('subscription:' + r.section_id) : null;
                            }).then(reload);
                        });
                    }
                }, _('Import'))
            ]);
        }));
    }, function () {
        box.remove();
    });
    return box;
}

// 首页订阅卡（同 iOS 首页订阅条）：当前订阅名 + 用量 + 到期，点「更新于…」直接刷新；「切换订阅」弹出菜单，
// 选了就切过去并重启生效；还没有订阅时直接给「粘贴链接添加」。
function renderSubscriptionCard(profiles, status, reload) {
    const card = E('div', { class: 'mx-subcard' });
    const current = uci.get('meowx', 'config', 'profile') || '';
    const subscriptions = uci.sections('meowx', 'subscription');
    const head = E('div', { class: 'mx-subcard__head' }, [E('span', { class: 'mx-subcard__label' }, _('Subscription'))]);
    card.appendChild(head);

    if (subscriptions.length == 0 && profiles.length == 0) {
        card.appendChild(E('div', { class: 'mx-subcard__empty' }, _('No subscription yet')));
        // 登录了主控：账户下的订阅直接列在这里，点「导入」下载并切过去。登录时只有账户下恰好一份才自动导入（同客户端，
        // 多份不替用户选），以前多份时卡片上什么都不显示，要自己去找（用户实报「登录后没有显示我的已有订阅」）
        if (status?.logged_in) {
            card.appendChild(renderAccountSubscriptions(subscriptions, reload));
        }
        card.appendChild(meowx.renderQuickAdd(function (section_id) {
            return section_id ? meowx.switchProfile('subscription:' + section_id).then(reload) : reload();
        }));
        return card;
    }

    // 切换菜单：本机订阅在前、上传的配置文件在后（客户端是本机订阅在前、账户下未下载的在后）
    const items = [];
    for (const sub of subscriptions) {
        items.push({ value: 'subscription:' + sub['.name'], title: meowx.subscriptionName(sub), group: _('Subscription') });
    }
    for (const file of profiles) {
        items.push({ value: 'file:' + file.name, title: file.name, group: _('Local Files') });
    }
    const menu = E('div', { class: 'mx-menu', role: 'menu' });
    let lastGroup = null;
    for (const item of items) {
        if (item.group != lastGroup) {
            menu.appendChild(E('div', { class: 'mx-menu__group' }, item.group));
            lastGroup = item.group;
        }
        menu.appendChild(E('button', {
            type: 'button',
            class: 'mx-menu__item' + (item.value == current ? ' is-current' : ''),
            role: 'menuitemradio',
            'aria-checked': item.value == current ? 'true' : 'false',
            click: function (ev) {
                menu.classList.remove('is-open');
                if (item.value == current) {
                    return;
                }
                return meowx.busy(switcher, function () {
                    return meowx.switchProfile(item.value).then(reload);
                });
            }
        }, item.title));
    }
    const manage = E('a', { class: 'mx-menu__item mx-menu__link', href: '#profile' }, _('Manage Subscriptions'));
    menu.appendChild(manage);
    // 登录了主控：菜单第一次打开时取账户下的订阅，还没下载到本机的列在后面（「账户订阅 · 未下载」），点了先下载再切（同客户端）
    let remoteLoaded = false;
    const loadRemote = function () {
        if (remoteLoaded || !status?.logged_in) {
            return;
        }
        remoteLoaded = true;
        const placeholder = E('div', { class: 'mx-menu__group' }, _('Account subscriptions…'));
        menu.insertBefore(placeholder, manage);
        meowx.panelSubscriptions().then(function (res) {
            const pending = meowx.notDownloaded(res?.subscriptions ?? [], subscriptions.map((s) => s.url));
            if (pending.length == 0) {
                placeholder.remove();
                return;
            }
            placeholder.textContent = _('Account subscriptions · not downloaded');
            for (const sub of pending) {
                menu.insertBefore(E('button', {
                    type: 'button',
                    class: 'mx-menu__item',
                    role: 'menuitem',
                    click: function () {
                        menu.classList.remove('is-open');
                        return meowx.busy(switcher, function () {
                            return meowx.addSubscription(sub.url, sub.name).then(function (r) {
                                return r?.section_id ? meowx.switchProfile('subscription:' + r.section_id) : null;
                            }).then(reload);
                        });
                    }
                }, sub.name), manage);
            }
        });
    };
    const switcher = E('button', {
            type: 'button',
        class: 'mx-subcard__switch',
        'aria-haspopup': 'menu',
        click: function (ev) {
            ev.stopPropagation();
            menu.classList.toggle('is-open');
            loadRemote();
        }
    }, current ? _('Switch Subscription') : _('Choose Subscription'));
    document.addEventListener('click', function (ev) {
        if (!menu.contains(ev.target)) {
            menu.classList.remove('is-open');
        }
    });
    head.appendChild(E('div', { class: 'mx-subcard__switch-wrap' }, [switcher, menu]));

    const active = current.startsWith('subscription:') ? uci.get('meowx', current.slice(13)) : null;
    if (active) {
        card.appendChild(E('div', { class: 'mx-subcard__name' }, meowx.subscriptionName(active)));
        card.appendChild(meowx.renderUsage(active, function () {
            return meowx.refreshSubscription(active['.name']).then(reload);
        }));
    } else if (current.startsWith('subscription:')) {
        // 在用的订阅已经不在了（被删掉等）：明确说出来，不当成「没选配置」
        card.appendChild(E('div', { class: 'mx-subcard__error' }, _('The subscription in use no longer exists. Choose a subscription again.')));
    } else if (current.startsWith('file:')) {
        card.appendChild(E('div', { class: 'mx-subcard__name' }, current.slice(5)));
        card.appendChild(E('div', { class: 'mx-subcard__hint' }, _('Local Files')));
    } else {
        card.appendChild(E('div', { class: 'mx-subcard__empty' }, _('No profile selected')));
    }
    return card;
}

function updateHero(hero, running, lastError) {
    hero.classList.toggle('is-running', !!running);
    hero.querySelector('.mx-status__text').textContent = running ? _('Running') : _('Not Running');
    // 「仅核心」开着时局域网不走内核：用户实报「路由器起来后电脑访问根本不走核心」，开关在下面表单里，不显眼。
    // 跟着轮询更新（保存后 uci 缓存会重新载入）
    hero.querySelector('.mx-hero__hint').hidden = uci.get('meowx', 'config', 'core_only') != '1';
    // 上次启动 / 重载 / 切换没成功（订阅不存在、缓存缺失又下载失败、配置测试不过等）：原因写在这里，别让用户只看到「未在运行」
    const error = hero.querySelector('.mx-hero__error');
    error.hidden = !lastError?.error;
    error.textContent = lastError?.error ? _('Last start or reload failed: %s').format(meowx.stripPeriod(lastError.error)) : '';
    error.title = lastError?.time ? new Date(lastError.time * 1000).toLocaleString() : '';
    return hero;
}

// 页面模块：由 main.js 在页内切换时加载、渲染（不再是独立视图，切页签不刷新页面）
return baseclass.extend({
    load: function () {
        return Promise.all([
            uci.load('meowx'),
            meowx.version(),
            meowx.status(),
            meowx.listProfiles(),
            meowx.panelStatus(),
            meowx.lastError(),
            meowx.entryOverrides()
        ]);
    },
    render: function (data) {
        const appVersion = data[1].app ?? '';
        const coreVersion = data[1].core ?? '';
        const running = data[2];
        const profiles = data[3];
        const panelStatus = data[4];

        let m, s, o;

        m = new form.Map('meowx', _('MeowX'), `${_('Transparent Proxy with Mihomo on OpenWrt.')}`);

        const hero = renderHero(appVersion, coreVersion, running, data[5]);

        // 账户卡、订阅卡，以及有生效中的入口覆盖时的「主控指定入口」卡（没有就不画）
        const cards = E('div', { class: 'mx-cards' });
        let entryCard = null;
        let entriesAt = Date.now();
        let lastEntries = [];
        // 卡片里的操作（管理员选入口、测延迟）要重画时调：refetch 为真先重新问内核，否则用手上的数据原地重画
        const updateEntries = function (refetch) {
            return refetch ? refreshEntries() : drawEntries(lastEntries);
        };
        const drawEntries = function (entries) {
            lastEntries = entries ?? [];
            const card = meowx.renderEntryCard(lastEntries, updateEntries);
            if (entryCard && card && entryCard.parentNode) {
                entryCard.replaceWith(card);
            } else {
                entryCard?.remove();
                if (card) {
                    cards.appendChild(card);
                }
            }
            entryCard = card;
        };
        const refreshEntries = function () {
            entriesAt = Date.now();
            return meowx.entryOverrides().then(drawEntries);
        };
        lastEntries = data[6] ?? [];
        entryCard = meowx.renderEntryCard(lastEntries, updateEntries);
        // 切回这一页时重取一次（main.js 调）
        this.refreshEntries = refreshEntries;

        poll.add(function () {
            return Promise.all([L.resolveDefault(meowx.status()), meowx.lastError()]).then(function (res) {
                updateHero(hero, res[0], res[1]);
                // 主控指定入口跟着这一轮走，不另起定时器：内核没在跑就收掉卡片、不问；在跑时路由器每问一次要起一个 curl，
                // 所以 30 秒才问一次，停在别的页签时不问（切回来有 onShow）
                if (!res[0]) {
                    drawEntries([]);
                } else if (Date.now() - entriesAt >= 30000 && !cards.closest('[hidden]')) {
                    return refreshEntries();
                }
            });
        });

        s = m.section(form.NamedSection, 'config', 'config', _('App Config'));

        o = s.option(form.Flag, 'enabled', _('Enable'));
        o.rmempty = false;

        // 当前用哪份配置只由订阅卡的「切换订阅」管（订阅与上传的配置文件都在那个菜单里）。表单里以前还有一个「选择配置文件」：
        // 卡片切换后表单还是旧值，点「保存并应用」会把卡片刚设的配置清掉（用户实报保存报 uci/delete 未找到、随后面板打不开）
        o = s.option(form.Value, 'start_delay', _('Start Delay'));
        o.datatype = 'uinteger';
        o.placeholder = _('Start Immidiately');

        o = s.option(form.Flag, 'scheduled_restart', _('Scheduled Restart'));
        o.rmempty = false;

        o = s.option(form.Value, 'scheduled_restart_cron', _('Scheduled Restart Cron'));
        o.retain = true;
        o.rmempty = false;
        o.depends('scheduled_restart', '1');

        o = s.option(form.Flag, 'test_profile', _('Test Profile'));
        o.rmempty = false;

        // 缺省关闭：新装即接管局域网流量（透明代理）。「仅核心」只按订阅原样跑内核、不下发防火墙 / 路由规则
        o = s.option(form.Flag, 'core_only', _('Core Only'));
        o.default = '0';
        o.rmempty = false;

        s = m.section(form.NamedSection, 'procd', 'procd', _('procd Config'));

        s.tab('general', _('General Config'));

        o = s.taboption('general', form.Flag, 'fast_reload', _('Fast Reload'));
        o.rmempty = false;

        s.tab('rlimit', _('RLIMIT Config'));

        o = s.taboption('rlimit', form.Value, 'rlimit_nproc_soft', _('Number of Processes Soft Limit'));
        o.datatype = 'uinteger';

        o = s.taboption('rlimit', form.Value, 'rlimit_nproc_hard', _('Number of Processes Hard Limit'));
        o.datatype = 'uinteger';

        o = s.taboption('rlimit', form.Value, 'rlimit_address_space_soft', _('Address Space Size Soft Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_address_space_hard', _('Address Space Size Hard Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_data_soft', _('Heap Size Soft Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_data_hard', _('Heap Size Hard Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_stack_soft', _('Stack Size Soft Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_stack_hard', _('Stack Size Hard Limit'));
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('rlimit', form.Value, 'rlimit_nofile_soft', _('Number of Open Files Soft Limit'));
        o.datatype = 'uinteger';

        o = s.taboption('rlimit', form.Value, 'rlimit_nofile_hard', _('Number of Open Files Hard Limit'));
        o.datatype = 'uinteger';

        s.tab('environment_variable', _('Environment Variable Config'));

        o = s.taboption('environment_variable', form.Value, 'env_go_max_procs', 'GOMAXPROCS');
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('environment_variable', form.Value, 'env_go_mem_limit', 'GOMEMLIMIT');
        o.datatype = 'uinteger';
        o.placeholder = _('Unlimited');

        o = s.taboption('environment_variable', form.DynamicList, 'env_safe_paths', _('Safe Paths'));
        o.load = function (section_id) {
            return this.super('load', section_id)?.split(':');
        };
        o.write = function (section_id, formvalue) {
            this.super('write', section_id, formvalue?.join(':'));
        };

        o = s.taboption('environment_variable', form.Flag, 'env_disable_loopback_detector', _('Disable Loopback Detector'));
        o.rmempty = false;

        o = s.taboption('environment_variable', form.Flag, 'env_disable_quic_go_gso', _('Disable GSO of quic-go'));
        o.rmempty = false;

        o = s.taboption('environment_variable', form.Flag, 'env_disable_quic_go_ecn', _('Disable ECN of quic-go'));
        o.rmempty = false;

        o = s.taboption('environment_variable', form.Flag, 'env_skip_system_ipv6_check', _('Skip System IPv6 Check'));
        o.rmempty = false;

        // 账户卡与订阅卡：登录 / 退出 / 刷新 / 切换之后，表单按新的 uci 原地重画（「选择配置文件」跟着变，不会把旧值写回去），
        // 两张卡换新的。不整页刷新——那样会白屏一下、进场动画重播
        const drawCards = function (status) {
            cards.replaceChildren(meowx.renderAccountCard(status, refresh), renderSubscriptionCard(profiles, status, refresh));
            if (entryCard) {
                cards.appendChild(entryCard);
            }
        };
        // 退出登录、切换订阅会改掉生效中的入口：跟着重取
        const refresh = function () {
            return meowx.reloadMap(m).then(() => meowx.panelStatus()).then(drawCards).then(refreshEntries);
        };
        drawCards(panelStatus);
        return meowx.decorate(m.render(), { hero: [hero, cards] });
    },
    onShow: function () {
        return this.refreshEntries?.();
    }
});
