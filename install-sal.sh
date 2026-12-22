#!/usr/bin/env bash
# Run as the same Linux user as the existing HC dashboard timer.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
cd "${HC_ROOT:-$HOME/Projects/HC_Bot}"
test -r logs/x_posts.jsonl || { echo 'Cannot find the HC X post log.'; exit 1; }
systemctl --user is-active --quiet hc-bot-dashboard.timer || { echo 'Dashboard timer is not active.'; exit 1; }
test "$(systemctl --user show hc-bot-dashboard.service -p WorkingDirectory --value)" = "$PWD" || { echo 'Dashboard working directory differs.'; exit 1; }
script="$PWD/data/bot-feed-sync/sal_feed.py"
dir="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/hc-bot-dashboard.service.d"
drop="$dir/90-bot-feed.conf"
/usr/bin/python3 "$here/sal_feed.py"
if [[ ${1:-} != --enable ]]; then
    echo 'Dry run only. Use --enable to publish confirmed posts and photos and hook future dashboard updates.'
    exit 0
fi
if [[ -e "$drop" ]] && ! grep -Fxq '# Managed by Bot Feed' "$drop"; then
    echo 'Existing unrelated dashboard override. Stopping.'
    exit 1
fi
install -m 600 "$here/sal_feed.py" "$script"
/usr/bin/python3 "$script" --push
mkdir -p "$dir"
printf '%s\n' '# Managed by Bot Feed' '[Service]' 'ExecStartPost=-/usr/bin/python3 data/bot-feed-sync/sal_feed.py --push' > "$drop"
systemctl --user daemon-reload
systemctl --user show hc-bot-dashboard.service -p ExecStartPost --value | grep -qF 'data/bot-feed-sync/sal_feed.py' || { echo 'Check dashboard override.'; exit 1; }
echo 'Bot Feed enabled on the existing dashboard timer.'
