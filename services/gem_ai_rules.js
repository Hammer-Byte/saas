/**
 * Compatibility shim: public GEM AI rule helpers now live in ai_rule_engine.js.
 * Keep exported names used by older imports (/api/scope, /api/rules, gem_public_texts).
 */
export {
    AI_RULE_ELIGIBILITY_ID as GEM_AI_RULE_ELIGIBILITY_ID,
    AI_RULE_SCOPE_ID as GEM_AI_RULE_SCOPE_ID,
    getPublicAiRuleText,
    getPublicRulesText,
    getPublicScopeText,
} from "./ai_rule_engine.js";
