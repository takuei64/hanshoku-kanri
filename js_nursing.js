// 哺乳・群編成・里子・死亡・21日齢離乳記録（母豚ステータス非連動）・母豚生年月日マスター

var Nursing = {
  list: [],
  activeSubTab: 'schedule', // 'schedule' | 'nursing'
  selectedSow: null,
  selectedFarrowDate: '',
  selectedSize: '',
  selectedFosterType: '里子入',

  switchSubTab: function(tab) {
    Nursing.activeSubTab = tab === 'nursing' ? 'nursing' : 'schedule';
    var schedBtn = document.getElementById('farrow-subtab-schedule');
    var nursBtn = document.getElementById('farrow-subtab-nursing');
    var schedView = document.getElementById('farrowing-schedule-view');
    var nursView = document.getElementById('farrowing-nursing-view');
    if (schedBtn) schedBtn.classList.toggle('active', Nursing.activeSubTab === 'schedule');
    if (nursBtn) nursBtn.classList.toggle('active', Nursing.activeSubTab === 'nursing');
    if (schedView) schedView.style.display = Nursing.activeSubTab === 'schedule' ? 'block' : 'none';
    if (nursView) nursView.style.display = Nursing.activeSubTab === 'nursing' ? 'block' : 'none';
    if (Nursing.activeSubTab === 'nursing') Nursing.render();
  },

  updateSubTabBadge: function() {
    var el = document.getElementById('farrow-subtab-nursing-count');
    if (el) el.textContent = Nursing.list.length > 0 ? '（' + Nursing.list.length + '）' : '';
  },

  findItem: function(sowNo) {
    for (var i = 0; i < Nursing.list.length; i++) {
      if (String(Nursing.list[i].sowNo) === String(sowNo)) return Nursing.list[i];
    }
    return null;
  },

  /** 分娩記録直後に哺乳一覧へローカル追加（画面更新を待たずに群編成できる） */
  addLocalFarrowing: function(sowNo, dateStr, totalBorn, stillBorn) {
    var existing = Nursing.findItem(sowNo);
    var live = Math.max(0, (Number(totalBorn) || 0) - (Number(stillBorn) || 0));
    var penNo = '未登録';
    var area = '';
    if (typeof SowLocation !== 'undefined' && SowLocation.list) {
      for (var i = 0; i < SowLocation.list.length; i++) {
        if (String(SowLocation.list[i].sowNo) === String(sowNo)) {
          penNo = SowLocation.list[i].penNo || '未登録';
          area = SowLocation.list[i].area || '';
          break;
        }
      }
    }
    var item = {
      sowNo: String(sowNo),
      penNo: penNo,
      area: area,
      farrowDate: dateStr || App.today(),
      ageDays: 0,
      totalBorn: Number(totalBorn) || 0,
      stillBorn: Number(stillBorn) || 0,
      liveBorn: live,
      groupCount: null,
      sizeClass: '',
      groupDate: '',
      groupMemo: '',
      fosterIn: 0,
      fosterOut: 0,
      deaths: 0,
      currentCount: live,
      events: [],
      weaning: null
    };
    if (existing) {
      var idx = Nursing.list.indexOf(existing);
      if (idx >= 0) Nursing.list.splice(idx, 1);
    }
    Nursing.list.push(item);
    Nursing.updateSubTabBadge();
    if (Nursing.activeSubTab === 'nursing') Nursing.render();
  },

  esc: function(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, function(c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  },

  render: function() {
    Nursing.updateSubTabBadge();
    var container = document.getElementById('nursing-list');
    if (!container) return;

    var query = (document.getElementById('nursing-search') && document.getElementById('nursing-search').value || '').trim();
    var items = Nursing.list;
    if (query) {
      items = items.filter(function(it) {
        return String(it.sowNo).indexOf(query) >= 0 || String(it.penNo).indexOf(query) >= 0;
      });
    }

    if (items.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<div>哺乳中の母豚がいません（直近45日以内の分娩が対象）</div>' +
        '</div>';
      return;
    }

    var html = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var ageBadgeCls = it.ageDays >= 20 && !it.weaning ? 'nursing-badge-wean' : 'nursing-badge-age';
      var ageText = it.ageDays + '日齢' + (it.ageDays >= 20 && !it.weaning ? ' 離乳目安' : '');
      var sizeBadge = it.sizeClass
        ? '<span class="nursing-badge nursing-badge-size-' + (it.sizeClass === '大' ? 'l' : it.sizeClass === '中' ? 'm' : 's') + '">サイズ:' + Nursing.esc(it.sizeClass) + '</span>'
        : '<span class="nursing-badge nursing-badge-unset">群編成未</span>';
      var weanBadge = it.weaning
        ? '<span class="nursing-badge nursing-badge-done">離乳済 ' + Nursing.esc((it.weaning.date || '').slice(5)) + '（' + it.weaning.weaned + '頭）</span>'
        : '';

      html += '<div class="card nursing-card">';
      html += '<div class="nursing-head">';
      html += '<div class="nursing-head-left" onclick="App.navigateTo(\'sowcard\', { sowNo: \'' + Nursing.esc(it.sowNo) + '\' })">';
      html += '<span class="sow-no">No.' + Nursing.esc(it.sowNo) + '</span>';
      html += '<span class="nursing-pen">Pen ' + Nursing.esc(it.penNo || '未登録') + '</span>';
      html += '</div>';
      html += '<span class="nursing-badge ' + ageBadgeCls + '">' + ageText + '</span>';
      html += '</div>';

      html += '<div class="nursing-badges">' + sizeBadge + weanBadge + '</div>';

      html += '<div class="nursing-stats">';
      html += '<div><span class="ns-label">分娩日</span><span class="ns-val">' + Nursing.esc((it.farrowDate || '').slice(5)) + '</span></div>';
      html += '<div><span class="ns-label">開始頭数</span><span class="ns-val">' + (it.groupCount !== null ? it.groupCount + '頭' : '産' + it.liveBorn) + '</span></div>';
      html += '<div><span class="ns-label">里子</span><span class="ns-val">+' + it.fosterIn + ' / -' + it.fosterOut + '</span></div>';
      html += '<div><span class="ns-label">死亡</span><span class="ns-val' + (it.deaths > 0 ? ' ns-danger' : '') + '">' + it.deaths + '頭</span></div>';
      html += '<div><span class="ns-label">現在</span><span class="ns-val ns-now">' + it.currentCount + '頭</span></div>';
      html += '</div>';

      if (it.events && it.events.length > 0) {
        html += '<div class="nursing-events">';
        var limit = Math.min(it.events.length, 4);
        for (var j = 0; j < limit; j++) {
          var ev = it.events[j];
          var evDesc = (ev.date || '').slice(5) + ' ' + ev.kind;
          if (ev.kind === '群編成') {
            evDesc += ' ' + ev.count + '頭' + (ev.sizeClass ? '(' + ev.sizeClass + ')' : '');
          } else {
            evDesc += ' ' + ev.count + '頭' + (ev.cause ? ' ' + ev.cause : '');
          }
          if (ev.memo) evDesc += '・' + ev.memo;
          html += '<div class="nursing-event-line">' + Nursing.esc(evDesc) + '</div>';
        }
        html += '</div>';
      }

      html += '<div class="nursing-actions">';
      html += '<button class="n-btn n-btn-group" onclick="Nursing.openGroupModal(\'' + Nursing.esc(it.sowNo) + '\')">' + (it.groupCount !== null ? '群編成修正' : '群編成') + '</button>';
      html += '<button class="n-btn n-btn-foster" onclick="Nursing.openFosterModal(\'' + Nursing.esc(it.sowNo) + '\')">里子</button>';
      html += '<button class="n-btn n-btn-death" onclick="Nursing.openDeathModal(\'' + Nursing.esc(it.sowNo) + '\')">死亡</button>';
      html += '<button class="n-btn n-btn-wean" onclick="Nursing.openWeaningModal(\'' + Nursing.esc(it.sowNo) + '\')">離乳</button>';
      html += '</div>';
      html += '</div>';
    }
    container.innerHTML = html;
  },

  // === 群編成モーダル ===
  openGroupModal: function(sowNo) {
    var it = Nursing.findItem(sowNo);
    Nursing.selectedSow = String(sowNo);
    Nursing.selectedFarrowDate = it ? (it.farrowDate || '') : '';
    document.getElementById('ng-sow-label').textContent = 'No.' + sowNo + (Nursing.selectedFarrowDate ? '（分娩 ' + Nursing.selectedFarrowDate.slice(5) + '）' : '');
    App.setDateDefault('ng-date');
    document.getElementById('ng-count').value = it && it.groupCount !== null ? it.groupCount : (it ? it.liveBorn : '');
    document.getElementById('ng-memo').value = it ? (it.groupMemo || '') : '';
    Nursing.selectSize(it && it.sizeClass ? it.sizeClass : '中');
    App.showModal('nursing-group-modal');
  },

  selectSize: function(size) {
    Nursing.selectedSize = size;
    var btns = document.querySelectorAll('#ng-size-chips button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('selected', btns[i].dataset.val === size);
    }
  },

  submitGroup: function() {
    var sowNo = Nursing.selectedSow;
    var farrowDate = Nursing.selectedFarrowDate;
    var dateStr = document.getElementById('ng-date').value;
    var countVal = document.getElementById('ng-count').value;
    var count = parseInt(countVal, 10);
    var sizeClass = Nursing.selectedSize;
    var memo = document.getElementById('ng-memo').value.trim();

    if (!sowNo) return;
    if (countVal === '' || isNaN(count) || count < 0) {
      App.toast('保育開始頭数を入力してください');
      return;
    }
    if (!sizeClass) {
      App.toast('サイズ区分（大・中・小）を選んでください');
      return;
    }
    if (!App.tryAction('ng-submit:' + sowNo)) return;

    App.hideModal('nursing-group-modal');
    App.armTapShield(400);

    var it = Nursing.findItem(sowNo);
    if (it) {
      it.groupCount = count;
      it.sizeClass = sizeClass;
      it.groupDate = dateStr;
      it.groupMemo = memo;
      it.currentCount = Math.max(0, count + it.fosterIn - it.fosterOut - it.deaths);
      it.events.unshift({ date: dateStr, kind: '群編成', count: count, sizeClass: sizeClass, cause: '', weightKg: '', memo: memo });
      Nursing.render();
    }
    OfflineSync.enqueue('recordNursingGroup', [sowNo, farrowDate, dateStr, count, sizeClass, memo]);
    App.toast('群編成を記録しました（' + count + '頭・' + sizeClass + '）');
  },

  // === 里子（入/出）モーダル ===
  openFosterModal: function(sowNo) {
    var it = Nursing.findItem(sowNo);
    Nursing.selectedSow = String(sowNo);
    Nursing.selectedFarrowDate = it ? (it.farrowDate || '') : '';
    document.getElementById('nf-sow-label').textContent = 'No.' + sowNo;
    App.setDateDefault('nf-date');
    document.getElementById('nf-count').value = '';
    document.getElementById('nf-memo').value = '';
    Nursing.selectFosterType('里子入');
    App.showModal('nursing-foster-modal');
  },

  selectFosterType: function(type) {
    Nursing.selectedFosterType = type;
    var btns = document.querySelectorAll('#nf-type-chips button');
    for (var i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('selected', btns[i].dataset.val === type);
    }
  },

  submitFoster: function() {
    var sowNo = Nursing.selectedSow;
    var farrowDate = Nursing.selectedFarrowDate;
    var dateStr = document.getElementById('nf-date').value;
    var type = Nursing.selectedFosterType;
    var count = parseInt(document.getElementById('nf-count').value, 10) || 0;
    var memo = document.getElementById('nf-memo').value.trim();

    if (!sowNo) return;
    if (count <= 0) { App.toast('頭数を入力してください'); return; }
    if (!App.tryAction('nf-submit:' + sowNo)) return;

    App.hideModal('nursing-foster-modal');
    App.armTapShield(400);

    var it = Nursing.findItem(sowNo);
    if (it) {
      if (type === '里子入') it.fosterIn += count;
      else it.fosterOut += count;
      var base = it.groupCount !== null ? it.groupCount : it.liveBorn;
      it.currentCount = Math.max(0, base + it.fosterIn - it.fosterOut - it.deaths);
      it.events.unshift({ date: dateStr, kind: type, count: count, sizeClass: '', cause: '', weightKg: '', memo: memo });
      Nursing.render();
    }
    OfflineSync.enqueue('recordNursingEvent', [sowNo, farrowDate, dateStr, type, count, '', '', memo]);
    App.toast(type + '（' + count + '頭）を記録しました');
  },

  // === 哺乳死亡モーダル ===
  openDeathModal: function(sowNo) {
    var it = Nursing.findItem(sowNo);
    Nursing.selectedSow = String(sowNo);
    Nursing.selectedFarrowDate = it ? (it.farrowDate || '') : '';
    document.getElementById('nd-sow-label').textContent = 'No.' + sowNo;
    App.setDateDefault('nd-date');
    document.getElementById('nd-count').value = '1';
    document.getElementById('nd-cause').value = '圧死';
    document.getElementById('nd-weight').value = '';
    document.getElementById('nd-memo').value = '';
    App.showModal('nursing-death-modal');
  },

  submitDeath: function() {
    var sowNo = Nursing.selectedSow;
    var farrowDate = Nursing.selectedFarrowDate;
    var dateStr = document.getElementById('nd-date').value;
    var count = parseInt(document.getElementById('nd-count').value, 10) || 0;
    var cause = document.getElementById('nd-cause').value || 'その他';
    var weight = document.getElementById('nd-weight').value.trim();
    var memo = document.getElementById('nd-memo').value.trim();

    if (!sowNo) return;
    if (count <= 0) { App.toast('頭数を入力してください'); return; }
    if (!App.tryAction('nd-submit:' + sowNo)) return;

    App.hideModal('nursing-death-modal');
    App.armTapShield(400);

    var it = Nursing.findItem(sowNo);
    if (it) {
      it.deaths += count;
      var base = it.groupCount !== null ? it.groupCount : it.liveBorn;
      it.currentCount = Math.max(0, base + it.fosterIn - it.fosterOut - it.deaths);
      it.events.unshift({ date: dateStr, kind: '死亡', count: count, sizeClass: '', cause: cause, weightKg: weight, memo: memo });
      Nursing.render();
    }
    if (typeof Farrowing !== 'undefined' && Farrowing.accidentList) {
      Farrowing.accidentList.unshift({ sowNo: sowNo, date: dateStr, count: count, cause: cause, weightKg: weight, memo: memo });
    }
    OfflineSync.enqueue('recordNursingEvent', [sowNo, farrowDate, dateStr, '死亡', count, cause, weight, memo]);
    App.toast('哺乳死亡（' + count + '頭・' + cause + '）を記録しました');
  },

  // === 21日齢離乳記録モーダル（母豚ステータス非連動） ===
  openWeaningModal: function(sowNo) {
    var it = Nursing.findItem(sowNo);
    Nursing.selectedSow = String(sowNo);
    document.getElementById('wean-sow-label').textContent = 'No.' + sowNo;
    App.setDateDefault('wean-date');
    document.getElementById('wean-count').value = it ? it.currentCount : '';
    document.getElementById('wean-deaths').value = it ? it.deaths : '0';
    document.getElementById('wean-memo').value = '';
    var hint = document.getElementById('wean-hint');
    if (hint) {
      if (it) {
        hint.textContent = '分娩 ' + it.farrowDate.slice(5) + '（' + it.ageDays + '日齢） / 現在推定 ' + it.currentCount + '頭 / 累計死亡 ' + it.deaths + '頭';
      } else {
        hint.textContent = '離乳シートに独立して記録します（母豚ステータス・ペンには影響しません）';
      }
    }
    App.showModal('weaning-modal');
  },

  submitWeaning: function() {
    var sowNo = Nursing.selectedSow;
    var dateStr = document.getElementById('wean-date').value;
    var countVal = document.getElementById('wean-count').value;
    var weaned = parseInt(countVal, 10);
    var deaths = parseInt(document.getElementById('wean-deaths').value, 10) || 0;
    var memo = document.getElementById('wean-memo').value.trim();

    if (!sowNo) return;
    if (countVal === '' || isNaN(weaned) || weaned < 0) {
      App.toast('離乳頭数を入力してください');
      return;
    }
    if (!App.tryAction('wean-submit:' + sowNo)) return;

    App.hideModal('weaning-modal');
    App.armTapShield(400);

    var it = Nursing.findItem(sowNo);
    if (it) {
      it.weaning = { date: dateStr, weaned: weaned, deaths: deaths, memo: memo };
      Nursing.render();
    }
    OfflineSync.enqueue('recordWeaning', [sowNo, dateStr, weaned, deaths, memo], {
      onSuccess: function() {
        if (typeof SowCard !== 'undefined') SowCard.refreshIfVisible(sowNo);
      }
    });
    App.toast('離乳を記録しました（' + weaned + '頭・ステータス変更なし）');
  },

  // === 母豚マスター（生年月日登録・編集）モーダル ===
  openSowMasterModal: function(preset) {
    preset = preset || {};
    var sowEl = document.getElementById('sm-sow-no');
    sowEl.value = preset.sowNo || '';
    sowEl.readOnly = !!preset.lockSowNo;
    var birth = String(preset.birthDate || '').replace(/\(推定\)$/, '').trim();
    document.getElementById('sm-birth-date').value = /^\d{4}-\d{2}-\d{2}$/.test(birth) ? birth : '';
    document.getElementById('sm-ear-tag').value = preset.earTag || '';
    document.getElementById('sm-parity').value = preset.introductionParity || '';
    document.getElementById('sm-title').textContent = preset.sowNo ? ('母豚マスター編集 No.' + preset.sowNo) : '母豚登録・生年月日マスター';
    App.showModal('sow-master-modal');
  },

  submitSowMaster: function() {
    var sowNo = (document.getElementById('sm-sow-no').value || '').trim();
    var birthDate = document.getElementById('sm-birth-date').value;
    var earTag = (document.getElementById('sm-ear-tag').value || '').trim();
    var parity = (document.getElementById('sm-parity').value || '').trim();

    if (!sowNo) { App.toast('母豚番号を入力してください'); return; }
    if (!birthDate && !earTag && !parity) { App.toast('生年月日または耳刻Noを入力してください'); return; }
    if (!App.tryAction('sm-submit:' + sowNo)) return;

    App.hideModal('sow-master-modal');
    App.armTapShield(400);

    // 現在表示中の個体カードがあればローカルも即反映
    if (typeof SowCard !== 'undefined' && SowCard.currentData && SowCard.currentData.info &&
        String(SowCard.currentData.info.sowNo) === String(sowNo)) {
      if (birthDate) SowCard.currentData.info.birthDate = birthDate;
      if (earTag) SowCard.currentData.info.earTag = earTag;
      if (parity) SowCard.currentData.info.introductionParity = parity;
      SowCard.rememberFresh(sowNo, SowCard.currentData);
      SowCard.render(SowCard.currentData);
    }

    OfflineSync.enqueue('upsertSowMaster', [sowNo, birthDate, earTag, parity], {
      onSuccess: function() {
        if (typeof SowCard !== 'undefined') SowCard.refreshIfVisible(sowNo);
      }
    });
    App.toast('No.' + sowNo + ' の母豚マスターを保存しました');
  }
};
