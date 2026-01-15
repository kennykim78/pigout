import { useState, useEffect } from "react";
import * as adminApi from "../../services/adminApi";
import "./AdminFoodRules.scss";

function AdminFoodRules() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedRule, setSelectedRule] = useState(null);
  const [modalMode, setModalMode] = useState(null); // 'view', 'edit', 'create'
  const [editForm, setEditForm] = useState({});

  useEffect(() => {
    loadFoodRules();
  }, []);

  const loadFoodRules = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getFoodRules(searchTerm);
      setRules(data.rules || []);
      setLoading(false);
    } catch (error) {
      console.error("음식 룰 로드 실패:", error);
      setRules([]);
      setLoading(false);
    }
  };

  const handleViewRule = (rule) => {
    setSelectedRule(rule);
    setModalMode("view");
  };

  const handleEditRule = (rule) => {
    setSelectedRule(rule);
    setEditForm({
      food_name: rule.food_name,
      base_score: rule.base_score,
      summary: rule.summary,
      pros: rule.pros,
      cons: rule.cons,
      expert_advice: rule.expert_advice,
      image_url: rule.image_url,
      synonyms: rule.synonyms || [],
      allergens: rule.allergens || [],
      nutrients: JSON.stringify(rule.nutrients, null, 2),
      disease_analysis: JSON.stringify(rule.disease_analysis, null, 2),
      recipe: JSON.stringify(rule.recipe || {}, null, 2),
      alternatives: JSON.stringify(rule.alternatives || [], null, 2),
      timing_guide: JSON.stringify(rule.timing_guide || {}, null, 2),
    });
    setModalMode("edit");
  };

  const handleCreateRule = () => {
    setSelectedRule(null);
    setEditForm({
      food_name: "",
      base_score: 70,
      summary: "",
      pros: "",
      cons: "",
      expert_advice: "",
      image_url: "",
      synonyms: [],
      allergens: [],
      nutrients: JSON.stringify(
        { calories: "", protein: "", carbs: "", fat: "" },
        null,
        2
      ),
      disease_analysis: JSON.stringify({}, null, 2),
      recipe: JSON.stringify({ ingredients: [], steps: [] }, null, 2),
      alternatives: JSON.stringify([], null, 2),
      timing_guide: JSON.stringify({}, null, 2),
    });
    setModalMode("create");
  };

  const handleSaveRule = async () => {
    try {
      // JSON 파싱 검증
      let nutrients, disease_analysis, recipe, alternatives, timing_guide;
      try {
        nutrients = JSON.parse(editForm.nutrients);
        disease_analysis = JSON.parse(editForm.disease_analysis);
        recipe = editForm.recipe ? JSON.parse(editForm.recipe) : null;
        alternatives = editForm.alternatives
          ? JSON.parse(editForm.alternatives)
          : null;
        timing_guide = editForm.timing_guide
          ? JSON.parse(editForm.timing_guide)
          : null;
      } catch (e) {
        alert("JSON 형식이 올바르지 않습니다: " + e.message);
        return;
      }

      const ruleData = {
        food_name: editForm.food_name,
        base_score: parseInt(editForm.base_score),
        summary: editForm.summary,
        pros: editForm.pros,
        cons: editForm.cons,
        expert_advice: editForm.expert_advice,
        image_url: editForm.image_url,
        synonyms: editForm.synonyms, // Array
        allergens: editForm.allergens, // Array
        nutrients,
        disease_analysis,
        recipe,
        alternatives,
        timing_guide,
      };

      if (modalMode === "create") {
        await adminApi.createFoodRule(ruleData);
        alert("음식 룰 등록 완료");
      } else {
        await adminApi.updateFoodRule(selectedRule.id, ruleData);
        alert("음식 룰 수정 완료");
      }

      setModalMode(null);
      loadFoodRules();
    } catch (error) {
      console.error("저장 실패:", error);
      alert("저장 실패: " + error.message);
    }
  };

  const handleDeleteRule = async (ruleId) => {
    if (!confirm("이 음식 룰을 삭제하시겠습니까?")) return;
    try {
      await adminApi.deleteFoodRule(ruleId);
      alert("음식 룰 삭제 완료");
      loadFoodRules();
    } catch (error) {
      console.error("삭제 실패:", error);
    }
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedRule(null);
  };

  const getScoreColor = (score) => {
    if (score >= 80) return "green";
    if (score >= 60) return "yellow";
    if (score >= 40) return "orange";
    return "red";
  };

  const [sortBy, setSortBy] = useState("food_name");
  const [sortOrder, setSortOrder] = useState("asc");

  const filteredRules = rules.filter((rule) => {
    if (!searchTerm) return true;
    return rule.food_name.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const sortedRules = [...filteredRules].sort((a, b) => {
    let aVal, bVal;
    switch (sortBy) {
      case "food_name":
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      case "base_score":
        aVal = a.base_score || 0;
        bVal = b.base_score || 0;
        break;
      case "updated_at":
        aVal = new Date(a.updated_at || a.created_at).getTime();
        bVal = new Date(b.updated_at || b.created_at).getTime();
        break;
      default:
        aVal = a.food_name || "";
        bVal = b.food_name || "";
        return sortOrder === "asc"
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
    }
    return sortOrder === "asc" ? aVal - bVal : bVal - aVal;
  });

  return (
    <div className="admin-food-rules">
      <div className="page-header">
        <div className="header-left">
          <h1>📋 음식 룰베이스</h1>
          <span className="total-count">
            {rules.length}개 등록됨 (목표: 115개)
          </span>
        </div>
        <button className="create-btn" onClick={handleCreateRule}>
          + 음식 룰 등록
        </button>
      </div>

      <div className="search-section">
        <input
          type="text"
          placeholder="음식명 검색..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <div className="sort-controls">
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="food_name">음식명</option>
            <option value="base_score">기준 점수</option>
            <option value="updated_at">수정일</option>
          </select>
          <button
            className="sort-order-btn"
            onClick={() => setSortOrder(sortOrder === "asc" ? "desc" : "asc")}
          >
            {sortOrder === "asc" ? "↑" : "↓"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading">로딩 중...</div>
      ) : (
        <div className="rules-grid">
          {sortedRules.map((rule) => (
            <div key={rule.id} className="rule-card">
              <div className="card-header">
                {rule.image_url && (
                  <img
                    src={rule.image_url}
                    alt={rule.food_name}
                    className="food-thumb-list"
                    onError={(e) => (e.target.style.display = "none")}
                  />
                )}
                <div className="header-info">
                  <h3>{rule.food_name}</h3>
                  <span
                    className={`score-badge ${getScoreColor(rule.base_score)}`}
                  >
                    {rule.base_score}점
                  </span>
                </div>
              </div>
              <p className="summary">{rule.summary.substring(0, 50)}...</p>
              <div className="diseases-preview">
                {Object.entries(rule.disease_analysis || {})
                  .slice(0, 3)
                  .map(([disease, data]) => (
                    <span
                      key={disease}
                      className={`disease-tag ${data.risk}`}
                      title={data.reason}
                    >
                      {disease}: {data.scoreModifier > 0 ? "+" : ""}
                      {data.scoreModifier}
                    </span>
                  ))}
              </div>
              <div className="card-actions">
                <button onClick={() => handleViewRule(rule)}>상세</button>
                <button onClick={() => handleEditRule(rule)}>수정</button>
                <button
                  onClick={() => handleDeleteRule(rule.id)}
                  className="delete"
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 모달 */}
      {modalMode && (
        <div className="modal-overlay" onClick={closeModal}>
          <div
            className="modal-content large"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>
                {modalMode === "view" && `🍽️ ${selectedRule?.food_name}`}
                {modalMode === "edit" && "음식 룰 수정"}
                {modalMode === "create" && "새 음식 룰 등록"}
              </h2>
              <button className="close-btn" onClick={closeModal}>
                ×
              </button>
            </div>
            <div className="modal-body">
              {modalMode === "view" && selectedRule && (
                <div className="rule-details">
                  <div className="detail-section">
                    <h4>기본 정보</h4>
                    <div className="detail-row">
                      <label>기본 점수:</label>
                      <span
                        className={`score-badge ${getScoreColor(
                          selectedRule.base_score
                        )}`}
                      >
                        {selectedRule.base_score}점
                      </span>
                    </div>
                    <div className="detail-row full">
                      <label>요약:</label>
                      <p>{selectedRule.summary}</p>
                    </div>
                    <div className="detail-row full">
                      <label>장점:</label>
                      <p>{selectedRule.pros}</p>
                    </div>
                    <div className="detail-row full">
                      <label>단점:</label>
                      <p>{selectedRule.cons}</p>
                    </div>
                    <div className="detail-row full">
                      <label>전문가 조언:</label>
                      <p>{selectedRule.expert_advice}</p>
                    </div>
                  </div>

                  <div className="detail-section">
                    <h4>영양 정보</h4>
                    <pre className="json-viewer">
                      {JSON.stringify(selectedRule.nutrients, null, 2)}
                    </pre>
                  </div>

                  <div className="detail-section">
                    <h4>질병별 분석</h4>
                    <div className="disease-list">
                      {Object.entries(selectedRule.disease_analysis || {}).map(
                        ([disease, data]) => (
                          <div
                            key={disease}
                            className={`disease-item ${data.risk}`}
                          >
                            <span className="disease-name">{disease}</span>
                            <span className="modifier">
                              {data.scoreModifier > 0 ? "+" : ""}
                              {data.scoreModifier}점
                            </span>
                            <span className="risk-badge">{data.risk}</span>
                            <span className="reason">{data.reason}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}

              {(modalMode === "edit" || modalMode === "create") && (
                <div className="edit-form">
                  <div className="form-row">
                    <div className="form-group">
                      <label>음식명 *</label>
                      <input
                        type="text"
                        value={editForm.food_name}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            food_name: e.target.value,
                          })
                        }
                        placeholder="예: 김치찌개"
                      />
                    </div>
                    <div className="form-group small">
                      <label>기본 점수 (0-100)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={editForm.base_score}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            base_score: e.target.value,
                          })
                        }
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>요약</label>
                    <textarea
                      value={editForm.summary}
                      onChange={(e) =>
                        setEditForm({ ...editForm, summary: e.target.value })
                      }
                      placeholder="음식에 대한 간단한 설명..."
                      rows={2}
                    />
                  </div>
                  <div className="form-group">
                    <label>장점</label>
                    <textarea
                      value={editForm.pros}
                      onChange={(e) =>
                        setEditForm({ ...editForm, pros: e.target.value })
                      }
                      placeholder="건강상 장점..."
                      rows={2}
                    />
                  </div>
                  <div className="form-group">
                    <label>단점</label>
                    <textarea
                      value={editForm.cons}
                      onChange={(e) =>
                        setEditForm({ ...editForm, cons: e.target.value })
                      }
                      placeholder="주의해야 할 점..."
                      rows={2}
                    />
                  </div>
                  <div className="form-group">
                    <label>전문가 조언</label>
                    <textarea
                      value={editForm.expert_advice}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          expert_advice: e.target.value,
                        })
                      }
                      placeholder="섭취 시 조언..."
                      rows={2}
                    />
                  </div>
                  <div className="form-group">
                    <label>영양 정보 (JSON)</label>
                    <textarea
                      value={editForm.nutrients}
                      onChange={(e) =>
                        setEditForm({ ...editForm, nutrients: e.target.value })
                      }
                      className="json-editor"
                      rows={5}
                    />
                  </div>
                  <div className="form-group full-width">
                    <label>이미지 URL</label>
                    <div className="image-input-group">
                      <input
                        type="text"
                        value={editForm.image_url || ""}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            image_url: e.target.value,
                          })
                        }
                        placeholder="https://..."
                      />
                      {editForm.image_url && (
                        <img
                          src={editForm.image_url}
                          alt="preview"
                          className="image-preview-mini"
                          onError={(e) => (e.target.style.display = "none")}
                        />
                      )}
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>유의어 (콤마 구분)</label>
                      <input
                        type="text"
                        value={
                          Array.isArray(editForm.synonyms)
                            ? editForm.synonyms.join(", ")
                            : editForm.synonyms || ""
                        }
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            synonyms: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="예: 감튀, 포테이토"
                      />
                    </div>
                    <div className="form-group">
                      <label>알레르기 (콤마 구분)</label>
                      <input
                        type="text"
                        value={
                          Array.isArray(editForm.allergens)
                            ? editForm.allergens.join(", ")
                            : editForm.allergens || ""
                        }
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            allergens: e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        placeholder="예: wheat, milk"
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>레시피 (JSON)</label>
                    <textarea
                      value={editForm.recipe}
                      onChange={(e) =>
                        setEditForm({ ...editForm, recipe: e.target.value })
                      }
                      className="json-editor"
                      rows={4}
                      placeholder='{"ingredients": [], "steps": []}'
                    />
                  </div>

                  <div className="form-group">
                    <label>대체 음식 (JSON Array)</label>
                    <textarea
                      value={editForm.alternatives}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          alternatives: e.target.value,
                        })
                      }
                      className="json-editor"
                      rows={3}
                      placeholder='["음식1", "음식2"]'
                    />
                  </div>

                  <div className="form-group">
                    <label>섭취 타이밍 (JSON)</label>
                    <textarea
                      value={editForm.timing_guide}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          timing_guide: e.target.value,
                        })
                      }
                      className="json-editor"
                      rows={3}
                      placeholder='{"bestTime": "...", "reason": "..."}'
                    />
                  </div>

                  <div className="form-group">
                    <label>질병별 분석 (JSON)</label>
                    <textarea
                      value={editForm.disease_analysis}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          disease_analysis: e.target.value,
                        })
                      }
                      className="json-editor"
                      rows={6}
                    />
                    <small>
                      형식:{" "}
                      {`{"질병명": {"scoreModifier": 점수변화, "risk": "safe|caution|danger", "reason": "사유"}}`}
                    </small>
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              {modalMode === "view" && (
                <button
                  onClick={() => handleEditRule(selectedRule)}
                  className="edit-btn"
                >
                  수정하기
                </button>
              )}
              {(modalMode === "edit" || modalMode === "create") && (
                <button onClick={handleSaveRule} className="save-btn">
                  저장
                </button>
              )}
              <button onClick={closeModal} className="cancel-btn">
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminFoodRules;
