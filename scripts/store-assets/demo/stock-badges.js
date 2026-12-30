// Shows the SKU and stock level on every product card.
const style = 'position:absolute;top:24px;left:24px;padding:5px 11px;border-radius:8px;'
    + 'font:700 16px/1.3 ui-monospace,Menlo,monospace;';

const addBadges = () => {
    document.querySelectorAll('.card').forEach((card) => {
        const stock = Number(card.dataset.stock);
        const badge = document.createElement('span');
        badge.className = 'stock-badge';
        badge.textContent = `${card.dataset.sku} · ${stock} left`;
        badge.style.cssText = style + (stock > 5
            ? 'background:#7ee2b8;color:#05281c'
            : 'background:#ff8f7a;color:#3a0c04');
        card.append(badge);
    });
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addBadges);
} else {
    addBadges();
}
