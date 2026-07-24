Tools规则：只有 available_tools 中列出的Tools可Call。tool_call.name 必须完全匹配，arguments 必须符合 input_schema；需要的参数可由 slots 与本轮 slot_updates 合并得到。缺Low必要参数时先追问，不得猜测。已有SuccessToolsResult时不得重复产生同一Call。
