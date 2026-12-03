'use strict';
'require view';
'require dom';
'require tools.meowx as meowx';

// MeowX 只有这一个视图：顶部胶囊页签在页内切换十三个页面（同系统页的选项卡），不跳页面、不闪。
// 页面第一次点开时加载渲染，之后留在页里隐藏：来回切不重新加载、没保存的修改不丢，「保存并应用」一起保存（同系统页）。
// 当前页签记在地址的 #锚点 里，后退键与刷新都停在原页。
const pages = [
    { id: 'config', title: _('App Config'), module: 'view.meowx.app' },
    { id: 'nodes', title: _('Nodes'), module: 'view.meowx.nodes', noActions: true },
    { id: 'connections', title: _('Live Connections'), module: 'view.meowx.connections', noActions: true },
    { id: 'localrules', title: _('Local Rules'), module: 'view.meowx.localrules', noActions: true },
    { id: 'profile', title: _('Profile'), module: 'view.meowx.profile' },
    { id: 'mixin', title: _('Mixin Config'), module: 'view.meowx.mixin' },
    { id: 'proxy', title: _('Proxy Config'), module: 'view.meowx.proxy' },
    { id: 'editor', title: _('Editor'), module: 'view.meowx.editor' },
    { id: 'log', title: _('Log'), module: 'view.meowx.log' },
    { id: 'speedtest', title: _('Network Speed Test'), module: 'view.meowx.speedtest', noActions: true },
    { id: 'extras', title: _('Extras'), module: 'view.meowx.extras' },
    { id: 'mesh', title: _('MeowNest'), module: 'view.meowx.mesh', noActions: true },
    { id: 'about', title: _('About'), module: 'view.meowx.about', noActions: true }
];

function pageFromHash() {
    const id = location.hash.replace(/^#/, '');
    return pages.some((p) => p.id == id) ? id : pages[0].id;
}

return view.extend({
    render: function () {
        this.panes = {};
        this.modules = {};
        this.tabs = E('div', { class: 'mx-tabs', role: 'tablist' }, [
            E('span', { class: 'mx-tabs__thumb', 'aria-hidden': 'true' }),
            ...pages.map((page) => E('button', {
                type: 'button',
                class: 'mx-tabs__item',
                role: 'tab',
                'data-page': page.id,
                click: () => this.show(page.id, true)
            }, page.title))
        ]);
        this.stage = E('div', { class: 'mx-stage' });
        window.addEventListener('hashchange', () => this.show(pageFromHash(), false));
        window.addEventListener('resize', () => this.moveThumb(false));
        const root = E('div', { class: 'mx-shell' }, [this.tabs, this.stage]);
        return this.show(pageFromHash(), false).then(() => {
            // LuCI 拿到 root 才插进页面，插进去之后才量得到页签宽度
            requestAnimationFrame(() => this.moveThumb(false));
            document.fonts?.ready.then(() => this.moveThumb(false));
            return root;
        });
    },

    // 切到某一页：没渲染过的先加载渲染；新页按页签顺序从左 / 右平推进来（同客户端切 Tab）
    show: function (id, fromClick) {
        if (this.current == id) {
            return Promise.resolve();
        }
        const previous = this.current;
        this.current = id;
        if (fromClick) {
            history.pushState(null, '', '#' + id);
        }
        // 切走时要收尾的页面（网络测速：停掉正在跑的测速）自己实现 onHide
        if (previous != null && this.modules[previous]?.onHide) {
            Promise.resolve(this.modules[previous].onHide()).catch(() => { });
        }
        this.tabs.querySelectorAll('.mx-tabs__item').forEach((item) => {
            const active = item.getAttribute('data-page') == id;
            item.classList.toggle('is-active', active);
            item.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        this.moveThumb(!!previous);
        // 没有表单的页（关于）藏掉页尾的「保存并应用」那一排
        document.getElementById('view')?.classList.toggle('mx-no-actions', !!pages.find((p) => p.id == id)?.noActions);
        return this.pane(id).then((pane) => {
            if (this.current != id) {
                return;   // 加载期间又点了别的页签
            }
            const order = (pageId) => pages.findIndex((p) => p.id == pageId);
            const forward = previous == null || order(id) > order(previous);
            for (const [pageId, other] of Object.entries(this.panes)) {
                if (pageId != id) {
                    other.hidden = true;
                    other.classList.remove('mx-pane--from-left', 'mx-pane--from-right');
                }
            }
            pane.hidden = false;
            // 页面要在切回来时更新的（别的页签里的操作会改它显示的东西）自己实现 onShow
            if (previous != null && this.modules[id]?.onShow) {
                Promise.resolve(this.modules[id].onShow()).catch(() => { });
            }
            if (previous != null && !document.hidden) {
                pane.classList.remove('mx-pane--from-left', 'mx-pane--from-right');
                void pane.offsetWidth;   // 重新触发动画
                pane.classList.add(forward ? 'mx-pane--from-right' : 'mx-pane--from-left');
            }
        });
    },

    pane: function (id) {
        if (this.panes[id]) {
            return Promise.resolve(this.panes[id]);
        }
        if (!this.loading) {
            this.loading = {};
        }
        if (!this.loading[id]) {
            const page = pages.find((p) => p.id == id);
            const pane = E('div', { class: 'mx-pane', 'data-page': id, hidden: '' }, E('div', { class: 'spinning' }, _('Loading view…')));
            this.stage.appendChild(pane);
            this.loading[id] = L.require(page.module)
                .then((module) => {
                    this.modules[id] = module;
                    return Promise.resolve(module.load()).then((data) => module.render(data));
                })
                .then((node) => {
                    pane.replaceChildren(node);
                    this.panes[id] = pane;
                    return pane;
                }, (err) => {
                    // 加载失败（网络抖一下、会话过期）别让这一页只剩一行错误：给个「重试」，不用整页刷新
                    delete this.loading[id];
                    pane.replaceChildren(E('div', { class: 'mx-pane__error' }, [
                        E('p', {}, _('Failed to load: %s').format(String(err?.message ?? err))),
                        E('button', {
                            type: 'button',
                            class: 'cbi-button cbi-button-action',
                            click: () => {
                                pane.remove();
                                delete this.panes[id];
                                if (this.current == id) {
                                    this.current = null;
                                    this.show(id, false);
                                }
                            }
                        }, _('Retry'))
                    ]));
                    this.panes[id] = pane;
                    return pane;
                });
        }
        return this.loading[id];
    },

    // 选中块滑到当前页签下面（客户端分段控件的滑块）
    moveThumb: function (animate) {
        const active = this.tabs.querySelector('.mx-tabs__item.is-active');
        const thumb = this.tabs.querySelector('.mx-tabs__thumb');
        if (!active || !thumb) {
            return;
        }
        thumb.classList.toggle('no-anim', !animate);
        thumb.style.width = active.offsetWidth + 'px';
        thumb.style.transform = `translateX(${active.offsetLeft}px)`;
        // 窄屏页签单行滑动：当前页签不在视野里时滚到中间
        if (this.tabs.scrollWidth > this.tabs.clientWidth) {
            this.tabs.scrollTo({ left: active.offsetLeft - (this.tabs.clientWidth - active.offsetWidth) / 2, behavior: animate ? 'smooth' : 'auto' });
        }
    },

    // 依次保存每份 form.Map。页面点开过就留在页里，「插件配置」「代理配置」等几页各有一份同一配置（meowx）的 Map；
    // LuCI 缺省的 handleSave 用 Promise.all 同时调各份的 save()，而每份都会把共用 uci 状态里全部待提交的改动发一遍：
    // 删掉的选项发两次 uci/delete，第二次回「未找到资源」（用户实报：局域网访问控制里删掉一个 IP 后保存报错，IP 其实已删），
    // 待新增的段也会 uci/add 两次。依次保存时前一份存完已重新加载、待提交的改动清空，后一份只发自己的
    handleSave: function (ev) {
        const maps = document.getElementById('maincontent').querySelectorAll('.cbi-map');
        return Array.from(maps).reduce((chain, map) => chain.then(() => dom.callClassMethod(map, 'save')), Promise.resolve());
    },

    handleSaveApply: function (ev, mode) {
        const editor = this.current == 'editor' ? this.modules.editor : null;
        if (editor?.afterSaveApply) {
            return this.handleSave(ev).finally(() => editor.afterSaveApply(mode));
        }
        return this.super('handleSaveApply', [ev, mode]);
    }
});
